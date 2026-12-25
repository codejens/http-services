"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.audioRouter = void 0;
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const zod_1 = require("zod");
const prisma_1 = require("../lib/prisma");
const json_1 = require("../lib/json");
const auth_1 = require("../middleware/auth");
const audioService_1 = require("../services/audioService");
exports.audioRouter = (0, express_1.Router)();
const uploadsDir = path_1.default.resolve(process.env.UPLOAD_DIR || path_1.default.resolve(process.cwd(), 'uploads'));
if (!fs_1.default.existsSync(uploadsDir)) {
    fs_1.default.mkdirSync(uploadsDir, { recursive: true });
}
const storage = multer_1.default.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
        const ext = path_1.default.extname(file.originalname).toLowerCase() || '.mp3';
        const safeName = `dict_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
        cb(null, safeName);
    },
});
const upload = (0, multer_1.default)({
    storage,
    limits: { fileSize: 30 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        if ((0, audioService_1.isAllowedMp3File)(file.originalname, file.mimetype)) {
            cb(null, true);
        }
        else {
            cb(new Error('仅支持上传 .mp3 格式音频文件'));
        }
    },
});
function formatDictation(d) {
    return {
        id: d.id,
        userId: d.userId,
        classId: d.classId,
        visibility: d.visibility,
        title: d.title,
        subject: d.subject,
        fileUrl: d.fileUrl,
        originalFilename: d.originalFilename,
        fileSizeBytes: d.fileSizeBytes,
        durationSec: d.durationSec,
        repeatCount: d.repeatCount,
        pauseSec: d.pauseSec,
        shuffleMode: d.shuffleMode,
        segments: (0, json_1.safeJsonParse)(d.segmentsJson, []),
        createdAt: d.createdAt,
    };
}
// 上传 MP3 并创建家听任务（支持附带初始词单文本自动均分时间段）
exports.audioRouter.post('/upload', auth_1.requireAuth, upload.single('file'), async (req, res, next) => {
    try {
        if (req.file && !(0, audioService_1.hasValidMp3Header)(req.file.path)) {
            fs_1.default.unlink(req.file.path, () => { });
            res.status(400).json({ code: 'INVALID_AUDIO', message: '文件内容不是有效的 MP3 音频' });
            return;
        }
        const body = req.body ?? {};
        const title = String(body.title || req.file?.originalname?.replace(/\.mp3$/i, '') || '未命名家听作业').trim();
        const subject = body.subject === 'english' ? 'english' : 'chinese';
        const durationSec = Math.max(10, Number(body.durationSec) || 60);
        const repeatCount = Math.min(3, Math.max(1, Number(body.repeatCount) || 2));
        const pauseSec = Math.min(15, Math.max(2, Number(body.pauseSec) || 5));
        const shuffleMode = body.shuffleMode === 'true' || body.shuffleMode === true;
        const wordsText = typeof body.wordsText === 'string' ? body.wordsText : '';
        const segments = wordsText.trim()
            ? (0, audioService_1.buildAutoSegments)(wordsText.split(/\r?\n|,|，/), durationSec)
            : [];
        const baseUrl = process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3001}`;
        const fileUrl = req.file ? `${baseUrl}/uploads/${req.file.filename}` : null;
        const created = await prisma_1.prisma.audioDictation.create({
            data: {
                userId: req.authUser.id,
                visibility: body.classId ? 'class' : 'private',
                classId: body.classId ? String(body.classId) : null,
                title,
                subject,
                fileUrl,
                originalFilename: req.file?.originalname ?? null,
                fileSizeBytes: req.file?.size ?? 0,
                durationSec,
                repeatCount,
                pauseSec,
                shuffleMode,
                segmentsJson: JSON.stringify(segments),
            },
        });
        res.status(201).json(formatDictation(created));
    }
    catch (err) {
        next(err);
    }
});
exports.audioRouter.get('/list', auth_1.requireAuth, async (req, res, next) => {
    try {
        const userId = req.authUser.id;
        const memberships = await prisma_1.prisma.classMember.findMany({
            where: { userId },
            select: { classId: true },
        });
        const classIds = memberships.map((m) => m.classId);
        const items = await prisma_1.prisma.audioDictation.findMany({
            where: {
                OR: [
                    { userId },
                    ...(classIds.length > 0 ? [{ classId: { in: classIds }, visibility: 'class' }] : []),
                ],
            },
            orderBy: { createdAt: 'desc' },
        });
        res.json({ items: items.map(formatDictation) });
    }
    catch (err) {
        next(err);
    }
});
async function canAccessDictation(item, userId) {
    if (item.userId === userId || item.visibility === 'public')
        return true;
    if (item.visibility === 'class' && item.classId) {
        const member = await prisma_1.prisma.classMember.findUnique({
            where: { classId_userId: { classId: item.classId, userId } },
        });
        return Boolean(member);
    }
    return false;
}
exports.audioRouter.get('/:id', auth_1.requireAuth, async (req, res, next) => {
    try {
        const item = await prisma_1.prisma.audioDictation.findUnique({ where: { id: String(req.params.id) } });
        if (!item) {
            res.status(404).json({ code: 'NOT_FOUND', message: '家听任务不存在' });
            return;
        }
        if (!(await canAccessDictation(item, req.authUser.id))) {
            res.status(403).json({ code: 'FORBIDDEN', message: '无权查看该家听任务' });
            return;
        }
        res.json(formatDictation(item));
    }
    catch (err) {
        next(err);
    }
});
const patchSchema = zod_1.z.object({
    title: zod_1.z.string().min(1).optional(),
    durationSec: zod_1.z.number().min(5).optional(),
    repeatCount: zod_1.z.number().int().min(1).max(3).optional(),
    pauseSec: zod_1.z.number().int().min(2).max(15).optional(),
    shuffleMode: zod_1.z.boolean().optional(),
    wordsText: zod_1.z.string().optional(),
    segments: zod_1.z
        .array(zod_1.z.object({
        index: zod_1.z.number().int().min(1),
        startSec: zod_1.z.number().min(0),
        endSec: zod_1.z.number().min(0),
        text: zod_1.z.string().min(1),
    }))
        .optional(),
});
exports.audioRouter.patch('/:id', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = patchSchema.parse(req.body);
        const existing = await prisma_1.prisma.audioDictation.findUnique({ where: { id: String(req.params.id) } });
        if (!existing) {
            res.status(404).json({ code: 'NOT_FOUND', message: '家听任务不存在' });
            return;
        }
        if (existing.userId !== req.authUser.id) {
            res.status(403).json({ code: 'FORBIDDEN', message: '仅创建者可修改该家听任务' });
            return;
        }
        const durationSec = parsed.durationSec ?? existing.durationSec;
        let nextSegmentsJson = existing.segmentsJson;
        if (parsed.segments) {
            nextSegmentsJson = JSON.stringify(parsed.segments);
        }
        else if (typeof parsed.wordsText === 'string') {
            const auto = (0, audioService_1.buildAutoSegments)(parsed.wordsText.split(/\r?\n|,|，/), durationSec);
            nextSegmentsJson = JSON.stringify(auto);
        }
        const updated = await prisma_1.prisma.audioDictation.update({
            where: { id: existing.id },
            data: {
                ...(parsed.title ? { title: parsed.title } : {}),
                durationSec,
                ...(parsed.repeatCount !== undefined ? { repeatCount: parsed.repeatCount } : {}),
                ...(parsed.pauseSec !== undefined ? { pauseSec: parsed.pauseSec } : {}),
                ...(parsed.shuffleMode !== undefined ? { shuffleMode: parsed.shuffleMode } : {}),
                segmentsJson: nextSegmentsJson,
            },
        });
        res.json(formatDictation(updated));
    }
    catch (err) {
        next(err);
    }
});
const logSchema = zod_1.z.object({
    totalWords: zod_1.z.number().int().min(0),
    wrongWords: zod_1.z.array(zod_1.z.string()).default([]),
    durationSec: zod_1.z.number().int().min(0).default(0),
});
exports.audioRouter.post('/:id/log', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = logSchema.parse(req.body);
        const dictationId = String(req.params.id);
        const item = await prisma_1.prisma.audioDictation.findUnique({ where: { id: dictationId } });
        if (!item) {
            res.status(404).json({ code: 'NOT_FOUND', message: '家听任务不存在' });
            return;
        }
        if (!(await canAccessDictation(item, req.authUser.id))) {
            res.status(403).json({ code: 'FORBIDDEN', message: '无权记录该家听任务' });
            return;
        }
        const created = await prisma_1.prisma.audioPracticeLog.create({
            data: {
                userId: req.authUser.id,
                dictationId,
                totalWords: parsed.totalWords,
                wrongWordsJson: JSON.stringify(parsed.wrongWords),
                durationSec: parsed.durationSec,
            },
        });
        res.status(201).json({
            ...created,
            wrongWords: parsed.wrongWords,
        });
    }
    catch (err) {
        next(err);
    }
});
exports.audioRouter.get('/:id/logs', auth_1.requireAuth, async (req, res, next) => {
    try {
        const dictationId = String(req.params.id);
        const item = await prisma_1.prisma.audioDictation.findUnique({ where: { id: dictationId } });
        if (!item) {
            res.status(404).json({ code: 'NOT_FOUND', message: '家听任务不存在' });
            return;
        }
        if (!(await canAccessDictation(item, req.authUser.id))) {
            res.status(403).json({ code: 'FORBIDDEN', message: '无权查看该家听记录' });
            return;
        }
        const logs = await prisma_1.prisma.audioPracticeLog.findMany({
            where: { dictationId, userId: req.authUser.id },
            orderBy: { createdAt: 'desc' },
            take: 10,
        });
        res.json({
            items: logs.map((l) => ({
                id: l.id,
                totalWords: l.totalWords,
                wrongWords: (0, json_1.safeJsonParse)(l.wrongWordsJson, []),
                durationSec: l.durationSec,
                createdAt: l.createdAt,
            })),
        });
    }
    catch (err) {
        next(err);
    }
});
exports.audioRouter.delete('/:id', auth_1.requireAuth, async (req, res, next) => {
    try {
        const dictationId = String(req.params.id);
        const existing = await prisma_1.prisma.audioDictation.findUnique({ where: { id: dictationId } });
        if (!existing) {
            res.status(404).json({ code: 'NOT_FOUND', message: '家听任务不存在' });
            return;
        }
        if (existing.userId !== req.authUser.id) {
            res.status(403).json({ code: 'FORBIDDEN', message: '仅创建者可删除该家听任务' });
            return;
        }
        await prisma_1.prisma.audioPracticeLog.deleteMany({ where: { dictationId } });
        await prisma_1.prisma.assignment.updateMany({
            where: { dictationId },
            data: { dictationId: null },
        });
        await prisma_1.prisma.audioDictation.delete({ where: { id: dictationId } });
        if (existing.fileUrl && existing.fileUrl.includes('/uploads/')) {
            const filename = path_1.default.basename(existing.fileUrl.split('/uploads/').pop() || '');
            if (filename) {
                const filePath = path_1.default.join(uploadsDir, filename);
                if (fs_1.default.existsSync(filePath))
                    fs_1.default.unlinkSync(filePath);
            }
        }
        res.json({ ok: true });
    }
    catch (err) {
        next(err);
    }
});
