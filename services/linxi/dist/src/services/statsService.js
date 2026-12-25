"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EBBINGHAUS_INTERVAL_DAYS = exports.MAX_EFFECTIVE_DURATION_SEC = void 0;
exports.clampDurationSec = clampDurationSec;
exports.getNextReviewDate = getNextReviewDate;
exports.recordMistakeOutcome = recordMistakeOutcome;
exports.buildUserAnalytics = buildUserAnalytics;
const prisma_1 = require("../lib/prisma");
exports.MAX_EFFECTIVE_DURATION_SEC = 180;
exports.EBBINGHAUS_INTERVAL_DAYS = [1, 3, 7, 14];
function clampDurationSec(rawSec) {
    const safeRaw = Number.isFinite(rawSec) ? Math.max(1, Math.round(rawSec)) : 1;
    const isDurationAnomaly = safeRaw > exports.MAX_EFFECTIVE_DURATION_SEC;
    const effectiveDurationSec = isDurationAnomaly ? exports.MAX_EFFECTIVE_DURATION_SEC : safeRaw;
    return { rawDurationSec: safeRaw, effectiveDurationSec, isDurationAnomaly };
}
function getNextReviewDate(stage) {
    const idx = Math.min(Math.max(stage, 0), exports.EBBINGHAUS_INTERVAL_DAYS.length - 1);
    const days = exports.EBBINGHAUS_INTERVAL_DAYS[idx];
    return new Date(Date.now() + days * 86400_000);
}
async function recordMistakeOutcome(params) {
    const existing = await prisma_1.prisma.mistakeItem.findUnique({
        where: { userId_questionId: { userId: params.userId, questionId: params.questionId } },
    });
    const now = new Date();
    if (!params.isCorrect) {
        if (!existing) {
            return prisma_1.prisma.mistakeItem.create({
                data: {
                    userId: params.userId,
                    questionId: params.questionId,
                    knowledgeTagId: params.knowledgeTagId,
                    subject: params.subject,
                    questionType: params.questionType,
                    errorCount: 1,
                    consecutiveCorrect: 0,
                    status: 'new',
                    reviewStage: 0,
                    nextReviewAt: getNextReviewDate(0),
                    lastWrongAt: now,
                },
            });
        }
        return prisma_1.prisma.mistakeItem.update({
            where: { id: existing.id },
            data: {
                errorCount: { increment: 1 },
                consecutiveCorrect: 0,
                status: 'reviewing',
                reviewStage: 0,
                nextReviewAt: getNextReviewDate(0),
                lastWrongAt: now,
            },
        });
    }
    // 答对了：只有已存在于错题本中的题才更新消灭进度
    if (!existing)
        return null;
    const newStreak = existing.consecutiveCorrect + 1;
    const newStage = Math.min(existing.reviewStage + 1, exports.EBBINGHAUS_INTERVAL_DAYS.length - 1);
    const newStatus = newStreak >= 2 ? 'mastered' : 'consolidating';
    return prisma_1.prisma.mistakeItem.update({
        where: { id: existing.id },
        data: {
            consecutiveCorrect: newStreak,
            reviewStage: newStage,
            status: newStatus,
            nextReviewAt: getNextReviewDate(newStage),
            lastReviewedAt: now,
        },
    });
}
function classifyQuadrant(accuracy, avgSec, expectedSec) {
    const highAcc = accuracy >= 0.8;
    const fast = avgSec <= expectedSec;
    if (highAcc && fast) {
        return {
            key: 'fast_high',
            label: '已熟练掌握',
            advice: '正确率高且速度达标，可以减少重复练习，节约时间。',
            priority: 4,
        };
    }
    if (highAcc && !fast) {
        return {
            key: 'slow_high',
            label: '需提速训练',
            advice: '思路正确但偏慢，建议做限时口算或速记小练提升熟练度。',
            priority: 3,
        };
    }
    if (!highAcc && fast) {
        return {
            key: 'fast_low',
            label: '审题粗心 / 蒙题预警',
            advice: '答题很快但容易错，复盘时先圈重点再作答，避免凭感觉。',
            priority: 2,
        };
    }
    return {
        key: 'slow_low',
        label: '核心知识盲区',
        advice: '耗时偏长且正确率低，建议优先看解析并刷 5 道同类型变式题。',
        priority: 1,
    };
}
async function buildUserAnalytics(userId) {
    const [answers, mistakes, dueReviewCount] = await Promise.all([
        prisma_1.prisma.answerRecord.findMany({
            where: { userId },
            include: {
                knowledgeTag: true,
                question: { select: { expectedDurationSec: true } },
            },
            orderBy: { createdAt: 'desc' },
        }),
        prisma_1.prisma.mistakeItem.findMany({
            where: { userId },
            include: { knowledgeTag: true },
        }),
        prisma_1.prisma.mistakeItem.count({
            where: {
                userId,
                status: { not: 'mastered' },
                nextReviewAt: { lte: new Date() },
            },
        }),
    ]);
    const tagMap = new Map();
    const ensureEntry = (tag) => {
        let entry = tagMap.get(tag.id);
        if (!entry) {
            entry = {
                knowledgeTagId: tag.id,
                code: tag.code,
                name: tag.name,
                category: tag.category,
                subject: tag.subject,
                totalAttempts: 0,
                correctAttempts: 0,
                totalEffectiveSec: 0,
                totalExpectedSec: 0,
                anomalyCount: 0,
                activeMistakeCount: 0,
                masteredMistakeCount: 0,
                totalErrorCount: 0,
            };
            tagMap.set(tag.id, entry);
        }
        return entry;
    };
    for (const ans of answers) {
        const entry = ensureEntry(ans.knowledgeTag);
        entry.totalAttempts += 1;
        if (ans.isCorrect)
            entry.correctAttempts += 1;
        entry.totalEffectiveSec += ans.effectiveDurationSec;
        entry.totalExpectedSec += ans.question.expectedDurationSec;
        if (ans.isDurationAnomaly)
            entry.anomalyCount += 1;
    }
    for (const m of mistakes) {
        const entry = ensureEntry(m.knowledgeTag);
        entry.totalErrorCount += m.errorCount;
        if (m.status === 'mastered')
            entry.masteredMistakeCount += 1;
        else
            entry.activeMistakeCount += 1;
    }
    const byKnowledgeTag = Array.from(tagMap.values())
        .map((item) => {
        const accuracy = item.totalAttempts > 0 ? item.correctAttempts / item.totalAttempts : 0;
        const avgDurationSec = item.totalAttempts > 0 ? Math.round((item.totalEffectiveSec / item.totalAttempts) * 10) / 10 : 0;
        const expectedAvgSec = item.totalAttempts > 0 ? Math.round((item.totalExpectedSec / item.totalAttempts) * 10) / 10 : 20;
        const quadrant = classifyQuadrant(accuracy, avgDurationSec, expectedAvgSec);
        return {
            ...item,
            accuracy: Math.round(accuracy * 1000) / 10, // 百分比 0-100
            avgDurationSec,
            expectedAvgSec,
            quadrant,
        };
    })
        .sort((a, b) => {
        if (a.quadrant.priority !== b.quadrant.priority) {
            return a.quadrant.priority - b.quadrant.priority;
        }
        return b.totalErrorCount - a.totalErrorCount;
    });
    // 按题型大类汇总
    const typeMap = new Map();
    for (const row of byKnowledgeTag) {
        const curr = typeMap.get(row.category) ?? { category: row.category, errorCount: 0, activeMistakes: 0 };
        curr.errorCount += row.totalErrorCount;
        curr.activeMistakes += row.activeMistakeCount;
        typeMap.set(row.category, curr);
    }
    const totalAnswers = answers.length;
    const totalCorrect = answers.filter((a) => a.isCorrect).length;
    const totalEffectiveSec = answers.reduce((acc, a) => acc + a.effectiveDurationSec, 0);
    const anomalyCount = answers.filter((a) => a.isDurationAnomaly).length;
    const quadrantsSummary = {
        fast_high: byKnowledgeTag.filter((i) => i.quadrant.key === 'fast_high').length,
        slow_high: byKnowledgeTag.filter((i) => i.quadrant.key === 'slow_high').length,
        fast_low: byKnowledgeTag.filter((i) => i.quadrant.key === 'fast_low').length,
        slow_low: byKnowledgeTag.filter((i) => i.quadrant.key === 'slow_low').length,
    };
    return {
        summary: {
            totalAnswers,
            overallAccuracy: totalAnswers > 0 ? Math.round((totalCorrect / totalAnswers) * 1000) / 10 : 0,
            avgEffectiveDurationSec: totalAnswers > 0 ? Math.round((totalEffectiveSec / totalAnswers) * 10) / 10 : 0,
            durationAnomalyFiltered: anomalyCount,
            maxEffectiveThresholdSec: exports.MAX_EFFECTIVE_DURATION_SEC,
            activeMistakeCount: mistakes.filter((m) => m.status !== 'mastered').length,
            masteredMistakeCount: mistakes.filter((m) => m.status === 'mastered').length,
            dueReviewCount,
        },
        quadrantsSummary,
        byCategory: Array.from(typeMap.values()).sort((a, b) => b.errorCount - a.errorCount),
        byKnowledgeTag,
    };
}
