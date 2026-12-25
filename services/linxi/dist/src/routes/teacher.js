"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.teacherRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const json_1 = require("../lib/json");
exports.teacherRouter = (0, express_1.Router)();
function generateJoinCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
}
const createClassSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(40),
    grade: zod_1.z.number().int().min(1).max(6).default(3),
});
// 教师建班（永久免费）
exports.teacherRouter.post('/classes', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = createClassSchema.parse(req.body);
        const userId = req.authUser.id;
        let joinCode = generateJoinCode();
        for (let i = 0; i < 5; i++) {
            const exists = await prisma_1.prisma.classroom.findUnique({ where: { joinCode } });
            if (!exists)
                break;
            joinCode = generateJoinCode();
        }
        const classroom = await prisma_1.prisma.classroom.create({
            data: {
                name: parsed.name,
                grade: parsed.grade,
                joinCode,
                teacherId: userId,
            },
        });
        await prisma_1.prisma.classMember.create({
            data: {
                classId: classroom.id,
                userId,
                studentName: req.authUser.nickname,
                role: 'teacher',
            },
        });
        res.status(201).json(classroom);
    }
    catch (err) {
        next(err);
    }
});
exports.teacherRouter.get('/classes', auth_1.requireAuth, async (req, res, next) => {
    try {
        const userId = req.authUser.id;
        const classes = await prisma_1.prisma.classroom.findMany({
            where: {
                OR: [
                    { teacherId: userId },
                    { members: { some: { userId } } },
                ],
            },
            include: {
                _count: { select: { members: true, assignments: true } },
            },
            orderBy: { createdAt: 'desc' },
        });
        res.json({
            items: classes.map((c) => ({
                id: c.id,
                name: c.name,
                grade: c.grade,
                joinCode: c.joinCode,
                teacherId: c.teacherId,
                memberCount: c._count.members,
                assignmentCount: c._count.assignments,
                isTeacher: c.teacherId === userId,
            })),
        });
    }
    catch (err) {
        next(err);
    }
});
const joinClassSchema = zod_1.z.object({
    joinCode: zod_1.z.string().min(4).max(10),
    studentName: zod_1.z.string().optional(),
});
exports.teacherRouter.post('/classes/join', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = joinClassSchema.parse(req.body);
        const classroom = await prisma_1.prisma.classroom.findUnique({ where: { joinCode: parsed.joinCode.trim() } });
        if (!classroom) {
            res.status(404).json({ code: 'NOT_FOUND', message: '班级码不存在，请核对老师分享的 6 位数字码' });
            return;
        }
        const member = await prisma_1.prisma.classMember.upsert({
            where: { classId_userId: { classId: classroom.id, userId: req.authUser.id } },
            update: { studentName: parsed.studentName || req.authUser.nickname },
            create: {
                classId: classroom.id,
                userId: req.authUser.id,
                studentName: parsed.studentName || req.authUser.nickname,
                role: 'student',
            },
        });
        res.json({ classroom, member });
    }
    catch (err) {
        next(err);
    }
});
const createAssignmentSchema = zod_1.z.object({
    classId: zod_1.z.string(),
    title: zod_1.z.string().min(2).max(80),
    description: zod_1.z.string().default(''),
    textbookNodeId: zod_1.z.string().optional(),
    dictationId: zod_1.z.string().optional(),
    questionIds: zod_1.z.array(zod_1.z.string()).optional(),
    dueDays: zod_1.z.number().int().min(1).max(30).default(3),
});
exports.teacherRouter.post('/assignments', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = createAssignmentSchema.parse(req.body);
        const classroom = await prisma_1.prisma.classroom.findUnique({ where: { id: parsed.classId } });
        if (!classroom) {
            res.status(404).json({ code: 'NOT_FOUND', message: '班级不存在' });
            return;
        }
        if (classroom.teacherId !== req.authUser.id) {
            res.status(403).json({ code: 'FORBIDDEN', message: '仅班级创建老师可布置作业' });
            return;
        }
        if (parsed.dictationId) {
            const dictation = await prisma_1.prisma.audioDictation.findUnique({ where: { id: parsed.dictationId } });
            if (!dictation) {
                res.status(404).json({ code: 'NOT_FOUND', message: '关联的家听任务不存在' });
                return;
            }
        }
        let questionIds = parsed.questionIds ?? [];
        if (questionIds.length === 0 && parsed.textbookNodeId) {
            const qs = await prisma_1.prisma.question.findMany({
                where: { textbookNodeId: parsed.textbookNodeId, visibility: 'public' },
                select: { id: true },
                take: 6,
            });
            questionIds = qs.map((q) => q.id);
        }
        const created = await prisma_1.prisma.assignment.create({
            data: {
                classId: parsed.classId,
                teacherId: req.authUser.id,
                title: parsed.title,
                description: parsed.description,
                textbookNodeId: parsed.textbookNodeId ?? null,
                dictationId: parsed.dictationId ?? null,
                questionIdsJson: JSON.stringify(questionIds),
                dueAt: new Date(Date.now() + parsed.dueDays * 86400_000),
            },
        });
        res.status(201).json({
            ...created,
            questionIds,
        });
    }
    catch (err) {
        next(err);
    }
});
exports.teacherRouter.get('/assignments', auth_1.requireAuth, async (req, res, next) => {
    try {
        const userId = req.authUser.id;
        const memberships = await prisma_1.prisma.classMember.findMany({
            where: { userId },
            select: { classId: true },
        });
        const classIds = memberships.map((m) => m.classId);
        const assignments = await prisma_1.prisma.assignment.findMany({
            where: {
                OR: [
                    { teacherId: userId },
                    ...(classIds.length > 0 ? [{ classId: { in: classIds } }] : []),
                ],
            },
            include: {
                classroom: { select: { name: true, joinCode: true } },
                dictation: { select: { id: true, title: true } },
                sessions: {
                    where: { userId, status: 'submitted' },
                    select: { id: true, score: true, submittedAt: true },
                    take: 1,
                },
            },
            orderBy: { createdAt: 'desc' },
        });
        res.json({
            items: assignments.map((a) => ({
                id: a.id,
                classId: a.classId,
                classroomName: a.classroom.name,
                title: a.title,
                description: a.description,
                dictation: a.dictation,
                questionCount: (0, json_1.safeJsonParse)(a.questionIdsJson, []).length,
                dueAt: a.dueAt,
                completed: a.sessions.length > 0,
                lastScore: a.sessions[0]?.score ?? null,
            })),
        });
    }
    catch (err) {
        next(err);
    }
});
// 班级作业提交率 & 全班高频错题 Top5（教师免费）
exports.teacherRouter.get('/classes/:id/stats', auth_1.requireAuth, async (req, res, next) => {
    try {
        const classId = String(req.params.id);
        const classroom = await prisma_1.prisma.classroom.findUnique({
            where: { id: classId },
            include: {
                members: { where: { role: 'student' } },
                assignments: {
                    include: {
                        sessions: { where: { status: 'submitted' }, select: { userId: true, score: true } },
                    },
                },
            },
        });
        if (!classroom) {
            res.status(404).json({ code: 'NOT_FOUND', message: '班级不存在' });
            return;
        }
        if (classroom.teacherId !== req.authUser.id) {
            res.status(403).json({ code: 'FORBIDDEN', message: '仅班级老师可查看全班统计' });
            return;
        }
        const studentIds = classroom.members.map((m) => m.userId);
        const totalStudents = studentIds.length;
        const assignmentStats = classroom.assignments.map((a) => {
            const submittedUsers = new Set(a.sessions.map((s) => s.userId));
            const avgScore = a.sessions.length > 0
                ? Math.round(a.sessions.reduce((sum, s) => sum + s.score, 0) / a.sessions.length)
                : 0;
            return {
                assignmentId: a.id,
                title: a.title,
                submittedCount: submittedUsers.size,
                totalStudents,
                submitRate: totalStudents > 0 ? Math.round((submittedUsers.size / totalStudents) * 100) : 0,
                avgScore,
            };
        });
        const mistakes = studentIds.length
            ? await prisma_1.prisma.mistakeItem.findMany({
                where: { userId: { in: studentIds } },
                include: { knowledgeTag: true },
            })
            : [];
        const tagAgg = new Map();
        for (const m of mistakes) {
            const curr = tagAgg.get(m.knowledgeTagId) ?? {
                name: m.knowledgeTag.name,
                errorCount: 0,
                studentCount: new Set(),
            };
            curr.errorCount += m.errorCount;
            curr.studentCount.add(m.userId);
            tagAgg.set(m.knowledgeTagId, curr);
        }
        const topWeakTags = Array.from(tagAgg.values())
            .map((t) => ({ name: t.name, errorCount: t.errorCount, affectedStudents: t.studentCount.size }))
            .sort((a, b) => b.errorCount - a.errorCount)
            .slice(0, 5);
        res.json({
            classroom: {
                id: classroom.id,
                name: classroom.name,
                joinCode: classroom.joinCode,
                totalStudents,
            },
            assignmentStats,
            topWeakTags,
        });
    }
    catch (err) {
        next(err);
    }
});
