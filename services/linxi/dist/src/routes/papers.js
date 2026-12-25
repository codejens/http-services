"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.papersRouter = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const express_1 = require("express");
const zod_1 = require("zod");
const prisma_1 = require("../lib/prisma");
const json_1 = require("../lib/json");
const auth_1 = require("../middleware/auth");
exports.papersRouter = (0, express_1.Router)();
const baseUploadDir = node_path_1.default.resolve(process.env.UPLOAD_DIR || node_path_1.default.resolve(process.cwd(), 'uploads'));
const papersUploadDir = node_path_1.default.join(baseUploadDir, 'papers');
if (!node_fs_1.default.existsSync(papersUploadDir)) {
    node_fs_1.default.mkdirSync(papersUploadDir, { recursive: true });
}
exports.papersRouter.get('/', async (req, res, next) => {
    try {
        const subject = typeof req.query.subject === 'string' && req.query.subject !== 'all' ? req.query.subject : undefined;
        const grade = req.query.grade ? Number(req.query.grade) : undefined;
        const semester = req.query.semester ? Number(req.query.semester) : undefined;
        const papers = await prisma_1.prisma.examPaper.findMany({
            where: {
                visibility: 'public',
                ...(subject ? { subject } : {}),
                ...(grade && Number.isFinite(grade) ? { grade } : {}),
                ...(semester && Number.isFinite(semester) ? { semester } : {}),
            },
            orderBy: { createdAt: 'desc' },
        });
        res.json({
            items: papers.map((p) => {
                const sections = (0, json_1.safeJsonParse)(p.sectionsJson, []);
                const questionCount = sections.reduce((sum, s) => sum + (s.items?.length || 0), 0);
                return {
                    id: p.id,
                    title: p.title,
                    subject: p.subject,
                    edition: p.edition,
                    grade: p.grade,
                    semester: p.semester,
                    totalScore: p.totalScore,
                    durationSec: p.durationSec,
                    hasAnswerPdf: p.hasAnswerPdf,
                    sectionCount: sections.length,
                    questionCount,
                    createdAt: p.createdAt,
                };
            }),
        });
    }
    catch (err) {
        next(err);
    }
});
exports.papersRouter.get('/:id', async (req, res, next) => {
    try {
        const paper = await prisma_1.prisma.examPaper.findUnique({ where: { id: String(req.params.id) } });
        if (!paper) {
            res.status(404).json({ code: 'NOT_FOUND', message: '试卷不存在' });
            return;
        }
        res.json({
            ...paper,
            sections: (0, json_1.safeJsonParse)(paper.sectionsJson, []),
        });
    }
    catch (err) {
        next(err);
    }
});
const uploadImageSchema = zod_1.z.object({
    filename: zod_1.z.string().min(1).max(120).default('crop.png'),
    dataUrl: zod_1.z.string().min(20),
});
exports.papersRouter.post('/upload-image', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = uploadImageSchema.parse(req.body ?? {});
        const match = parsed.dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
        if (!match) {
            res.status(400).json({ code: 'INVALID_IMAGE', message: '仅支持 PNG / JPEG / WebP 的 base64 图片' });
            return;
        }
        const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.length > 5 * 1024 * 1024) {
            res.status(400).json({ code: 'FILE_TOO_LARGE', message: '单张图片不能超过 5MB' });
            return;
        }
        const safeBase = parsed.filename
            .replace(/\.[^.]+$/, '')
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .slice(0, 40) || 'img';
        const fileName = `${safeBase}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
        node_fs_1.default.writeFileSync(node_path_1.default.join(papersUploadDir, fileName), buffer);
        res.status(201).json({ url: `/uploads/papers/${fileName}` });
    }
    catch (err) {
        next(err);
    }
});
const importQuestionSchema = zod_1.z.object({
    orderNo: zod_1.z.string().min(1).max(30),
    points: zod_1.z.number().min(0.5).max(100),
    questionType: zod_1.z.enum(['choice', 'judge', 'fill', 'calc', 'manual']),
    stemText: zod_1.z.string().min(1),
    subText: zod_1.z.string().optional(),
    imageUrl: zod_1.z.string().nullable().optional(),
    options: zod_1.z
        .array(zod_1.z.object({
        key: zod_1.z.string().min(1).max(4),
        label: zod_1.z.string(),
        imageUrl: zod_1.z.string().nullable().optional(),
    }))
        .nullable()
        .optional(),
    answerValue: zod_1.z.string().default(''),
    aliases: zod_1.z.array(zod_1.z.string()).optional(),
    inputMode: zod_1.z.enum(['number', 'fraction', 'compare', 'unit', 'expr', 'text']).optional(),
    referenceImageUrl: zod_1.z.string().nullable().optional(),
    aiEstimated: zod_1.z.boolean().optional(),
    analysis: zod_1.z.string().default(''),
    knowledgeTagCode: zod_1.z.string().optional(),
});
const importPaperSchema = zod_1.z.object({
    title: zod_1.z.string().min(2).max(120),
    subject: zod_1.z.enum(['math', 'chinese', 'english']).default('math'),
    edition: zod_1.z.string().default('人教版'),
    grade: zod_1.z.number().int().min(1).max(6).default(3),
    semester: zod_1.z.number().int().min(1).max(2).default(1),
    totalScore: zod_1.z.number().int().min(1).max(200).default(100),
    durationSec: zod_1.z.number().int().min(60).max(14400).default(3600),
    sourcePdf: zod_1.z.string().optional(),
    hasAnswerPdf: zod_1.z.boolean().default(false),
    visibility: zod_1.z.enum(['public', 'class', 'private']).default('public'),
    sections: zod_1.z
        .array(zod_1.z.object({
        title: zod_1.z.string().min(1).max(80),
        totalPoints: zod_1.z.number().min(0).max(200).default(0),
        questions: zod_1.z.array(importQuestionSchema).min(1),
    }))
        .min(1),
});
exports.papersRouter.post('/import', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = importPaperSchema.parse(req.body ?? {});
        const fallbackTag = await prisma_1.prisma.knowledgeTag.findFirst({
            where: { subject: parsed.subject },
        });
        if (!fallbackTag) {
            res.status(400).json({ code: 'NO_KNOWLEDGE_TAG', message: '该学科暂无可用知识点标签' });
            return;
        }
        const allTags = await prisma_1.prisma.knowledgeTag.findMany({
            where: { subject: parsed.subject },
            select: { id: true, code: true },
        });
        const tagByCode = new Map(allTags.map((t) => [t.code, t.id]));
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            const sections = [];
            let questionCount = 0;
            for (const sec of parsed.sections) {
                const items = [];
                let computedPoints = 0;
                for (const q of sec.questions) {
                    const tagId = (q.knowledgeTagCode && tagByCode.get(q.knowledgeTagCode)) || fallbackTag.id;
                    const createdQ = await tx.question.create({
                        data: {
                            subject: parsed.subject,
                            knowledgeTagId: tagId,
                            questionType: q.questionType,
                            difficulty: 2,
                            expectedDurationSec: q.questionType === 'manual' ? 120 : 40,
                            stemJson: JSON.stringify({
                                text: q.stemText,
                                subText: q.subText || undefined,
                                imageUrl: q.imageUrl || null,
                            }),
                            optionsJson: q.options ? JSON.stringify(q.options) : null,
                            answerJson: JSON.stringify({
                                value: q.answerValue,
                                ...(q.aliases?.length ? { aliases: q.aliases } : {}),
                                ...(q.inputMode ? { inputMode: q.inputMode } : {}),
                                ...(q.referenceImageUrl ? { referenceImageUrl: q.referenceImageUrl } : {}),
                                ...(q.aiEstimated ? { aiEstimated: true } : {}),
                            }),
                            analysis: q.analysis || (q.aiEstimated ? 'AI 推算参考解析，请复核。' : '详见参考答案。'),
                            visibility: parsed.visibility === 'public' ? 'public' : 'private',
                            creatorId: req.authUser.id,
                        },
                    });
                    items.push({ questionId: createdQ.id, orderNo: q.orderNo, points: q.points });
                    computedPoints += q.points;
                    questionCount += 1;
                }
                sections.push({
                    title: sec.title,
                    totalPoints: sec.totalPoints || computedPoints,
                    items,
                });
            }
            const paper = await tx.examPaper.create({
                data: {
                    title: parsed.title,
                    subject: parsed.subject,
                    edition: parsed.edition,
                    grade: parsed.grade,
                    semester: parsed.semester,
                    totalScore: parsed.totalScore,
                    durationSec: parsed.durationSec,
                    sectionsJson: JSON.stringify(sections),
                    sourcePdf: parsed.sourcePdf ?? null,
                    hasAnswerPdf: parsed.hasAnswerPdf,
                    visibility: parsed.visibility,
                    creatorId: req.authUser.id,
                },
            });
            return { paper, questionCount };
        });
        res.status(201).json(result);
    }
    catch (err) {
        next(err);
    }
});
exports.papersRouter.delete('/:id', auth_1.requireAuth, async (req, res, next) => {
    try {
        const paperId = String(req.params.id);
        const paper = await prisma_1.prisma.examPaper.findUnique({ where: { id: paperId } });
        if (!paper) {
            res.status(404).json({ code: 'NOT_FOUND', message: '试卷不存在' });
            return;
        }
        if (paper.creatorId !== req.authUser.id && req.authUser.role !== 'teacher') {
            res.status(403).json({ code: 'FORBIDDEN', message: '无权删除该试卷' });
            return;
        }
        await prisma_1.prisma.practiceSession.updateMany({
            where: { paperId },
            data: { paperId: null },
        });
        await prisma_1.prisma.examPaper.delete({ where: { id: paperId } });
        res.json({ ok: true });
    }
    catch (err) {
        next(err);
    }
});
