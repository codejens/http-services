"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mistakesRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const prisma_1 = require("../lib/prisma");
const json_1 = require("../lib/json");
const auth_1 = require("../middleware/auth");
const entitlement_1 = require("../middleware/entitlement");
const statsService_1 = require("../services/statsService");
const variantGenerator_1 = require("../services/variantGenerator");
exports.mistakesRouter = (0, express_1.Router)();
// ==================== 免费层：错题本查看 / 原题重做 / 错因标记 ====================
exports.mistakesRouter.get('/', auth_1.requireAuth, async (req, res, next) => {
    try {
        const userId = req.authUser.id;
        const subject = typeof req.query.subject === 'string' && req.query.subject !== 'all' ? req.query.subject : undefined;
        const status = typeof req.query.status === 'string' && req.query.status !== 'all' ? req.query.status : undefined;
        const items = await prisma_1.prisma.mistakeItem.findMany({
            where: {
                userId,
                ...(subject ? { subject } : {}),
                ...(status ? { status } : {}),
            },
            include: {
                knowledgeTag: true,
                question: { include: { knowledgeTag: true } },
            },
            orderBy: { lastWrongAt: 'desc' },
        });
        // 免费版也返回一段简洁的预警摘要，促发升级查看完整诊断的动机
        const activeItems = items.filter((i) => i.status !== 'mastered');
        const tagCounts = new Map();
        for (const m of activeItems) {
            const curr = tagCounts.get(m.knowledgeTagId) ?? {
                name: m.knowledgeTag.name,
                count: 0,
                tagId: m.knowledgeTagId,
            };
            curr.count += m.errorCount;
            tagCounts.set(m.knowledgeTagId, curr);
        }
        const topWeakTag = Array.from(tagCounts.values()).sort((a, b) => b.count - a.count)[0] ?? null;
        res.json({
            isPro: (0, auth_1.isActivePro)(req.authUser),
            summary: {
                totalCount: items.length,
                activeCount: activeItems.length,
                masteredCount: items.filter((i) => i.status === 'mastered').length,
                topWeakTag,
            },
            items: items.map((m) => ({
                id: m.id,
                questionId: m.questionId,
                subject: m.subject,
                questionType: m.questionType,
                errorCount: m.errorCount,
                consecutiveCorrect: m.consecutiveCorrect,
                status: m.status,
                errorReason: m.errorReason,
                reviewStage: m.reviewStage,
                nextReviewAt: m.nextReviewAt,
                lastWrongAt: m.lastWrongAt,
                knowledgeTag: m.knowledgeTag,
                question: (0, json_1.serializeQuestion)(m.question, true),
            })),
        });
    }
    catch (err) {
        next(err);
    }
});
const redoSchema = zod_1.z.object({
    userAnswer: zod_1.z.string(),
    durationSec: zod_1.z.number().min(0).default(15),
});
exports.mistakesRouter.post('/:id/redo', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = redoSchema.parse(req.body);
        const userId = req.authUser.id;
        const mistake = await prisma_1.prisma.mistakeItem.findFirst({
            where: { id: String(req.params.id), userId },
            include: { question: true },
        });
        if (!mistake) {
            res.status(404).json({ code: 'NOT_FOUND', message: '错题记录不存在' });
            return;
        }
        const { isCorrect, expected } = (0, json_1.checkQuestionAnswer)(mistake.question.answerJson, parsed.userAnswer);
        const { rawDurationSec, effectiveDurationSec, isDurationAnomaly } = (0, statsService_1.clampDurationSec)(parsed.durationSec);
        const session = await prisma_1.prisma.practiceSession.create({
            data: {
                userId,
                mode: 'review',
                subject: mistake.subject,
                title: '错题原题重做',
                totalCount: 1,
                correctCount: isCorrect ? 1 : 0,
                totalDurationSec: effectiveDurationSec,
                score: isCorrect ? 100 : 0,
                status: 'submitted',
                submittedAt: new Date(),
            },
        });
        await prisma_1.prisma.answerRecord.create({
            data: {
                sessionId: session.id,
                userId,
                questionId: mistake.questionId,
                knowledgeTagId: mistake.knowledgeTagId,
                questionType: mistake.questionType,
                userAnswerJson: JSON.stringify({ value: parsed.userAnswer }),
                isCorrect,
                rawDurationSec,
                effectiveDurationSec,
                isDurationAnomaly,
            },
        });
        const updated = await (0, statsService_1.recordMistakeOutcome)({
            userId,
            questionId: mistake.questionId,
            knowledgeTagId: mistake.knowledgeTagId,
            subject: mistake.subject,
            questionType: mistake.questionType,
            isCorrect,
            isReviewAttempt: true,
        });
        res.json({
            isCorrect,
            correctAnswer: expected,
            analysis: mistake.question.analysis,
            mistakeStatus: updated?.status ?? mistake.status,
            consecutiveCorrect: updated?.consecutiveCorrect ?? 0,
            nextReviewAt: updated?.nextReviewAt ?? mistake.nextReviewAt,
            message: isCorrect
                ? updated?.status === 'mastered'
                    ? '连续答对 2 次，这道错题已被成功消灭！'
                    : '订正通过！再间隔巩固 1 次即可标记为已掌握。'
                : '还是答错啦，已为你保留在待复习列表并重置复习周期。',
        });
    }
    catch (err) {
        next(err);
    }
});
const reasonSchema = zod_1.z.object({
    errorReason: zod_1.z.enum(['careless', 'concept', 'slow']),
});
exports.mistakesRouter.patch('/:id/reason', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = reasonSchema.parse(req.body);
        const mistake = await prisma_1.prisma.mistakeItem.findFirst({
            where: { id: String(req.params.id), userId: req.authUser.id },
        });
        if (!mistake) {
            res.status(404).json({ code: 'NOT_FOUND', message: '错题记录不存在' });
            return;
        }
        const updated = await prisma_1.prisma.mistakeItem.update({
            where: { id: mistake.id },
            data: { errorReason: parsed.errorReason },
        });
        res.json({ id: updated.id, errorReason: updated.errorReason });
    }
    catch (err) {
        next(err);
    }
});
// ==================== 会员增值层（统一挂载 requireProMember） ====================
exports.mistakesRouter.get('/analytics', auth_1.requireAuth, (0, entitlement_1.requireProMember)('analytics'), async (req, res, next) => {
    try {
        const analytics = await (0, statsService_1.buildUserAnalytics)(req.authUser.id);
        res.json(analytics);
    }
    catch (err) {
        next(err);
    }
});
exports.mistakesRouter.get('/review-due', auth_1.requireAuth, (0, entitlement_1.requireProMember)('review_plan'), async (req, res, next) => {
    try {
        const items = await prisma_1.prisma.mistakeItem.findMany({
            where: {
                userId: req.authUser.id,
                status: { not: 'mastered' },
                nextReviewAt: { lte: new Date() },
            },
            include: {
                knowledgeTag: true,
                question: { include: { knowledgeTag: true } },
            },
            orderBy: [{ reviewStage: 'asc' }, { errorCount: 'desc' }],
        });
        res.json({
            count: items.length,
            items: items.map((m) => ({
                id: m.id,
                reviewStage: m.reviewStage,
                nextReviewAt: m.nextReviewAt,
                errorCount: m.errorCount,
                knowledgeTag: m.knowledgeTag,
                question: (0, json_1.serializeQuestion)(m.question, false),
            })),
        });
    }
    catch (err) {
        next(err);
    }
});
const variantSchema = zod_1.z.object({
    knowledgeTagId: zod_1.z.string().optional(),
    count: zod_1.z.number().int().min(1).max(10).default(5),
});
exports.mistakesRouter.post('/variant-practice', auth_1.requireAuth, (0, entitlement_1.requireProMember)('variant_practice'), async (req, res, next) => {
    try {
        const parsed = variantSchema.parse(req.body ?? {});
        const userId = req.authUser.id;
        let targetTagId = parsed.knowledgeTagId;
        if (!targetTagId) {
            // 未指定考点时自动选活跃错题最多的薄弱考点
            const topMistake = await prisma_1.prisma.mistakeItem.findFirst({
                where: { userId, status: { not: 'mastered' } },
                orderBy: [{ errorCount: 'desc' }, { lastWrongAt: 'desc' }],
            });
            if (!topMistake) {
                res.status(400).json({ code: 'NO_MISTAKES', message: '暂无活跃错题，先去练习吧！' });
                return;
            }
            targetTagId = topMistake.knowledgeTagId;
        }
        const result = await (0, variantGenerator_1.generateVariantQuestionsForTag)({
            userId,
            knowledgeTagId: targetTagId,
            count: parsed.count,
        });
        const session = await prisma_1.prisma.practiceSession.create({
            data: {
                userId,
                mode: 'variant',
                subject: result.tag.subject,
                title: `变式巩固：${result.tag.name}`,
                totalCount: result.questions.length,
                questionIdsJson: JSON.stringify(result.questions.map((q) => q.id)),
                status: 'ongoing',
            },
        });
        res.json({
            sessionId: session.id,
            mode: session.mode,
            title: session.title,
            generatedType: result.generatedType,
            knowledgeTag: result.tag,
            questions: result.questions.map((q) => (0, json_1.serializeQuestion)(q, false)),
        });
    }
    catch (err) {
        next(err);
    }
});
exports.mistakesRouter.get('/export-sheet', auth_1.requireAuth, (0, entitlement_1.requireProMember)('export_sheet'), async (req, res, next) => {
    try {
        const items = await prisma_1.prisma.mistakeItem.findMany({
            where: { userId: req.authUser.id, status: { not: 'mastered' } },
            include: { knowledgeTag: true, question: true },
            orderBy: [{ subject: 'asc' }, { knowledgeTagId: 'asc' }],
        });
        res.json({
            generatedAt: new Date().toISOString(),
            title: `${req.authUser.nickname}的专属错题打印卷`,
            totalCount: items.length,
            items: items.map((m, idx) => ({
                no: idx + 1,
                subject: m.subject,
                knowledgeTag: m.knowledgeTag.name,
                stem: (0, json_1.safeJsonParse)(m.question.stemJson, { text: '' }).text,
                options: (0, json_1.safeJsonParse)(m.question.optionsJson, null),
                answer: (0, json_1.safeJsonParse)(m.question.answerJson, { value: '' }).value,
                analysis: m.question.analysis,
            })),
        });
    }
    catch (err) {
        next(err);
    }
});
