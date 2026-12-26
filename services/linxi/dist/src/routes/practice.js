"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.practiceRouter = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const multer_1 = __importDefault(require("multer"));
const express_1 = require("express");
const zod_1 = require("zod");
const prisma_1 = require("../lib/prisma");
const json_1 = require("../lib/json");
const auth_1 = require("../middleware/auth");
const statsService_1 = require("../services/statsService");
const variantGenerator_1 = require("../services/variantGenerator");
exports.practiceRouter = (0, express_1.Router)();
const baseUploadDir = node_path_1.default.resolve(process.env.UPLOAD_DIR || node_path_1.default.resolve(process.cwd(), 'uploads'));
const answersUploadDir = node_path_1.default.join(baseUploadDir, 'answers');
if (!node_fs_1.default.existsSync(answersUploadDir)) {
    node_fs_1.default.mkdirSync(answersUploadDir, { recursive: true });
}
const photoUpload = (0, multer_1.default)({
    storage: multer_1.default.diskStorage({
        destination: (_req, _file, cb) => cb(null, answersUploadDir),
        filename: (_req, file, cb) => {
            const ext = node_path_1.default.extname(file.originalname).toLowerCase() || '.jpg';
            cb(null, `ans_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
        },
    }),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const ext = node_path_1.default.extname(file.originalname).toLowerCase();
        if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
            cb(null, true);
        }
        else {
            cb(new Error('仅支持上传 jpg / png / webp 图片'));
        }
    },
});
exports.practiceRouter.post('/upload-answer-photo', auth_1.requireAuth, photoUpload.single('file'), (req, res) => {
    if (!req.file) {
        res.status(400).json({ code: 'NO_FILE', message: '未收到图片文件' });
        return;
    }
    res.status(201).json({ url: `/uploads/answers/${req.file.filename}` });
});
const SUBJECT_LABELS = {
    math: '数学',
    chinese: '语文',
    english: '英语',
};
function pickRandom(items, limit) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, limit);
}
const startSchema = zod_1.z.object({
    mode: zod_1.z.enum(['sync', 'free', 'exam', 'review', 'assignment', 'paper']),
    subject: zod_1.z.enum(['math', 'chinese', 'english']).default('math'),
    textbookNodeId: zod_1.z.string().optional(),
    assignmentId: zod_1.z.string().optional(),
    paperId: zod_1.z.string().optional(),
    limit: zod_1.z.number().int().min(1).max(30).default(10),
});
exports.practiceRouter.post('/start', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = startSchema.parse(req.body);
        const userId = req.authUser.id;
        let title = '自由练习';
        let questions = [];
        let durationLimitSec = null;
        let paperId = null;
        let paperTotalScore = null;
        const paperMetaMap = new Map();
        if (parsed.mode === 'paper' && parsed.paperId) {
            const paper = await prisma_1.prisma.examPaper.findUnique({ where: { id: parsed.paperId } });
            if (!paper) {
                res.status(404).json({ code: 'NOT_FOUND', message: '试卷不存在' });
                return;
            }
            const sections = (0, json_1.safeJsonParse)(paper.sectionsJson, []);
            const orderedIds = [];
            for (const sec of sections) {
                for (const item of sec.items || []) {
                    orderedIds.push(item.questionId);
                    paperMetaMap.set(item.questionId, {
                        sectionTitle: sec.title,
                        orderNo: item.orderNo,
                        points: item.points,
                    });
                }
            }
            const found = await prisma_1.prisma.question.findMany({
                where: { id: { in: orderedIds } },
                include: { knowledgeTag: true },
            });
            const qById = new Map(found.map((q) => [q.id, q]));
            questions = orderedIds.map((id) => qById.get(id)).filter((q) => Boolean(q));
            title = paper.title;
            durationLimitSec = paper.durationSec;
            paperId = paper.id;
            paperTotalScore = paper.totalScore;
        }
        else if (parsed.mode === 'assignment' && parsed.assignmentId) {
            const assignment = await prisma_1.prisma.assignment.findUnique({ where: { id: parsed.assignmentId } });
            if (!assignment) {
                res.status(404).json({ code: 'NOT_FOUND', message: '作业不存在' });
                return;
            }
            if (assignment.teacherId !== userId) {
                const membership = await prisma_1.prisma.classMember.findUnique({
                    where: { classId_userId: { classId: assignment.classId, userId } },
                });
                if (!membership) {
                    res.status(403).json({ code: 'FORBIDDEN', message: '你还未加入该作业所属班级' });
                    return;
                }
            }
            const qIds = (0, json_1.safeJsonParse)(assignment.questionIdsJson, []);
            questions = await prisma_1.prisma.question.findMany({
                where: { id: { in: qIds } },
                include: { knowledgeTag: true },
            });
            title = `作业：${assignment.title}`;
        }
        else if (parsed.mode === 'sync' && parsed.textbookNodeId) {
            const node = await prisma_1.prisma.textbookNode.findUnique({ where: { id: parsed.textbookNodeId } });
            if (!node) {
                res.status(404).json({ code: 'NOT_FOUND', message: '教材单元不存在' });
                return;
            }
            questions = await prisma_1.prisma.question.findMany({
                where: { textbookNodeId: node.id, visibility: 'public' },
                include: { knowledgeTag: true },
                take: parsed.limit,
            });
            title = node.title;
        }
        else if (parsed.mode === 'exam') {
            if (parsed.textbookNodeId) {
                const node = await prisma_1.prisma.textbookNode.findUnique({ where: { id: parsed.textbookNodeId } });
                if (!node) {
                    res.status(404).json({ code: 'NOT_FOUND', message: '教材单元不存在' });
                    return;
                }
                questions = await (0, variantGenerator_1.generateUnitExamQuestions)({
                    userId,
                    textbookNodeId: node.id,
                    limit: parsed.limit,
                });
                title = `${node.title} · 单元测验`;
                durationLimitSec = Math.max(questions.length * 45, 300);
            }
            else {
                const pool = await prisma_1.prisma.question.findMany({
                    where: {
                        subject: parsed.subject,
                        visibility: 'public',
                    },
                    include: { knowledgeTag: true },
                    take: 200,
                });
                questions = pickRandom(pool, parsed.limit);
                title = `${SUBJECT_LABELS[parsed.subject] || '综合'}模拟小测验`;
                durationLimitSec = Math.max(questions.length * 45, 300);
            }
        }
        else if (parsed.mode === 'review') {
            const mistakes = await prisma_1.prisma.mistakeItem.findMany({
                where: { userId, status: { not: 'mastered' } },
                orderBy: { nextReviewAt: 'asc' },
                take: parsed.limit,
                include: { question: { include: { knowledgeTag: true } } },
            });
            questions = mistakes.map((m) => m.question);
            title = '错题复习专练';
        }
        else {
            const pool = await prisma_1.prisma.question.findMany({
                where: { subject: parsed.subject, visibility: 'public' },
                include: { knowledgeTag: true },
                take: 200,
            });
            questions = pickRandom(pool, parsed.limit);
            title = `${SUBJECT_LABELS[parsed.subject] || '综合'}自由刷题`;
        }
        if (questions.length === 0) {
            res.status(400).json({ code: 'NO_QUESTIONS', message: '当前条件下暂无题目' });
            return;
        }
        const session = await prisma_1.prisma.practiceSession.create({
            data: {
                userId,
                mode: parsed.mode,
                subject: parsed.subject,
                textbookNodeId: parsed.textbookNodeId ?? null,
                assignmentId: parsed.assignmentId ?? null,
                paperId,
                title,
                totalCount: questions.length,
                questionIdsJson: JSON.stringify(questions.map((q) => q.id)),
                status: 'ongoing',
            },
        });
        res.json({
            sessionId: session.id,
            mode: session.mode,
            title: session.title,
            paperId,
            totalScore: paperTotalScore,
            durationLimitSec,
            questions: questions.map((q) => ({
                ...(0, json_1.serializeQuestion)(q, false),
                ...(paperMetaMap.has(q.id) ? paperMetaMap.get(q.id) : {}),
            })),
        });
    }
    catch (err) {
        next(err);
    }
});
const submitSchema = zod_1.z.object({
    sessionId: zod_1.z.string(),
    answers: zod_1.z
        .array(zod_1.z.object({
        questionId: zod_1.z.string(),
        userAnswer: zod_1.z.string(),
        photoUrl: zod_1.z.string().nullable().optional(),
        durationSec: zod_1.z.number().min(0),
    }))
        .min(1),
});
exports.practiceRouter.post('/submit', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = submitSchema.parse(req.body);
        const userId = req.authUser.id;
        const session = await prisma_1.prisma.practiceSession.findFirst({
            where: { id: parsed.sessionId, userId },
            include: { paper: true },
        });
        if (!session) {
            res.status(404).json({ code: 'NOT_FOUND', message: '练习记录不存在' });
            return;
        }
        if (session.status === 'submitted') {
            res.status(409).json({ code: 'ALREADY_SUBMITTED', message: '该练习已交卷，请勿重复提交' });
            return;
        }
        const paperPointsMap = new Map();
        if (session.paper) {
            const sections = (0, json_1.safeJsonParse)(session.paper.sectionsJson, []);
            for (const sec of sections) {
                for (const item of sec.items || []) {
                    paperPointsMap.set(item.questionId, {
                        orderNo: item.orderNo,
                        points: item.points,
                        sectionTitle: sec.title,
                    });
                }
            }
        }
        const qIds = parsed.answers.map((a) => a.questionId);
        const dbQuestions = await prisma_1.prisma.question.findMany({
            where: { id: { in: qIds } },
            include: { knowledgeTag: true },
        });
        const qMap = new Map(dbQuestions.map((q) => [q.id, q]));
        let correctCount = 0;
        let totalEffectiveDurationSec = 0;
        let anomalyCount = 0;
        let newMistakeCount = 0;
        let earnedScoreSum = 0;
        let pendingManualCount = 0;
        const details = [];
        for (const ans of parsed.answers) {
            const q = qMap.get(ans.questionId);
            if (!q)
                continue;
            const isManual = q.questionType === 'manual';
            const parsedAnswer = (0, json_1.safeJsonParse)(q.answerJson, { value: '' });
            const { isCorrect, expected } = isManual
                ? { isCorrect: false, expected: parsedAnswer.value || '见参考答案图' }
                : (0, json_1.checkQuestionAnswer)(q.answerJson, ans.userAnswer);
            const { rawDurationSec, effectiveDurationSec, isDurationAnomaly } = (0, statsService_1.clampDurationSec)(ans.durationSec);
            const meta = paperPointsMap.get(q.id);
            const earnedPoints = isManual ? 0 : isCorrect ? (meta?.points ?? 0) : 0;
            if (isManual) {
                pendingManualCount += 1;
            }
            else if (isCorrect) {
                correctCount += 1;
                earnedScoreSum += earnedPoints;
            }
            else {
                newMistakeCount += 1;
            }
            totalEffectiveDurationSec += effectiveDurationSec;
            if (isDurationAnomaly)
                anomalyCount += 1;
            await prisma_1.prisma.answerRecord.create({
                data: {
                    sessionId: session.id,
                    userId,
                    questionId: q.id,
                    knowledgeTagId: q.knowledgeTagId,
                    questionType: q.questionType,
                    userAnswerJson: JSON.stringify({
                        value: ans.userAnswer,
                        ...(ans.photoUrl ? { photoUrl: ans.photoUrl } : {}),
                        ...(meta ? { points: meta.points, earnedPoints } : {}),
                    }),
                    isCorrect,
                    rawDurationSec,
                    effectiveDurationSec,
                    isDurationAnomaly,
                },
            });
            if (!isManual) {
                await (0, statsService_1.recordMistakeOutcome)({
                    userId,
                    questionId: q.id,
                    knowledgeTagId: q.knowledgeTagId,
                    subject: q.subject,
                    questionType: q.questionType,
                    isCorrect,
                    isReviewAttempt: session.mode === 'review' || session.mode === 'variant',
                });
            }
            details.push({
                questionId: q.id,
                questionType: q.questionType,
                orderNo: meta?.orderNo ?? null,
                sectionTitle: meta?.sectionTitle ?? null,
                points: meta?.points ?? null,
                earnedPoints: meta ? earnedPoints : null,
                pendingManual: isManual,
                stem: (0, json_1.safeJsonParse)(q.stemJson, { text: '' }),
                knowledgeTagName: q.knowledgeTag.name,
                userAnswer: ans.userAnswer,
                photoUrl: ans.photoUrl ?? null,
                correctAnswer: expected,
                referenceImageUrl: parsedAnswer.referenceImageUrl ?? null,
                isCorrect,
                analysis: q.analysis,
                rawDurationSec,
                effectiveDurationSec,
                isDurationAnomaly,
            });
        }
        const totalCount = details.length;
        const score = session.paper
            ? Math.round(earnedScoreSum * 10) / 10
            : totalCount > 0
                ? Math.round((correctCount / totalCount) * 100)
                : 0;
        const updatedSession = await prisma_1.prisma.practiceSession.update({
            where: { id: session.id },
            data: {
                totalCount,
                correctCount,
                totalDurationSec: totalEffectiveDurationSec,
                score: Math.round(score),
                status: 'submitted',
                submittedAt: new Date(),
            },
        });
        res.json({
            sessionId: updatedSession.id,
            title: updatedSession.title,
            mode: updatedSession.mode,
            totalScore: session.paper?.totalScore ?? 100,
            pendingManualCount,
            totalCount,
            correctCount,
            wrongCount: newMistakeCount,
            score,
            accuracy: totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0,
            totalDurationSec: totalEffectiveDurationSec,
            durationAnomalyFiltered: anomalyCount,
            details,
        });
    }
    catch (err) {
        next(err);
    }
});
const gradeManualSchema = zod_1.z.object({
    grades: zod_1.z
        .array(zod_1.z.object({
        questionId: zod_1.z.string(),
        earnedPoints: zod_1.z.number().min(0).max(100),
        isCorrect: zod_1.z.boolean(),
    }))
        .min(1),
});
exports.practiceRouter.post('/sessions/:id/grade-manual', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = gradeManualSchema.parse(req.body ?? {});
        const userId = req.authUser.id;
        const session = await prisma_1.prisma.practiceSession.findFirst({
            where: { id: String(req.params.id), userId },
            include: { paper: true, answers: true },
        });
        if (!session) {
            res.status(404).json({ code: 'NOT_FOUND', message: '练习记录不存在' });
            return;
        }
        const paperPointsMap = new Map();
        if (session.paper) {
            const sections = (0, json_1.safeJsonParse)(session.paper.sectionsJson, []);
            for (const sec of sections) {
                for (const item of sec.items || []) {
                    paperPointsMap.set(item.questionId, item.points);
                }
            }
        }
        for (const g of parsed.grades) {
            const record = session.answers.find((a) => a.questionId === g.questionId);
            if (!record)
                continue;
            const maxPoints = paperPointsMap.get(g.questionId) ?? g.earnedPoints;
            const safePoints = Math.min(Math.max(g.earnedPoints, 0), maxPoints);
            const prevJson = (0, json_1.safeJsonParse)(record.userAnswerJson, {});
            await prisma_1.prisma.answerRecord.update({
                where: { id: record.id },
                data: {
                    isCorrect: g.isCorrect,
                    userAnswerJson: JSON.stringify({ ...prevJson, earnedPoints: safePoints, graded: true }),
                },
            });
            const q = await prisma_1.prisma.question.findUnique({ where: { id: g.questionId } });
            if (q) {
                await (0, statsService_1.recordMistakeOutcome)({
                    userId,
                    questionId: q.id,
                    knowledgeTagId: q.knowledgeTagId,
                    subject: q.subject,
                    questionType: q.questionType,
                    isCorrect: g.isCorrect,
                });
            }
        }
        const refreshed = await prisma_1.prisma.answerRecord.findMany({ where: { sessionId: session.id } });
        const correctCount = refreshed.filter((a) => a.isCorrect).length;
        const totalScoreSum = refreshed.reduce((sum, a) => {
            const obj = (0, json_1.safeJsonParse)(a.userAnswerJson, {});
            return sum + (typeof obj.earnedPoints === 'number' ? obj.earnedPoints : a.isCorrect ? (paperPointsMap.get(a.questionId) ?? 0) : 0);
        }, 0);
        const score = session.paper
            ? Math.round(totalScoreSum * 10) / 10
            : Math.round((correctCount / Math.max(refreshed.length, 1)) * 100);
        await prisma_1.prisma.practiceSession.update({
            where: { id: session.id },
            data: { correctCount, score: Math.round(score) },
        });
        res.json({
            sessionId: session.id,
            score,
            correctCount,
            totalScore: session.paper?.totalScore ?? 100,
        });
    }
    catch (err) {
        next(err);
    }
});
exports.practiceRouter.get('/sessions/recent', auth_1.requireAuth, async (req, res, next) => {
    try {
        const items = await prisma_1.prisma.practiceSession.findMany({
            where: { userId: req.authUser.id, status: 'submitted' },
            orderBy: { submittedAt: 'desc' },
            take: 10,
        });
        res.json({ items });
    }
    catch (err) {
        next(err);
    }
});
