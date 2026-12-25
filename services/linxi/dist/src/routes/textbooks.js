"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.textbooksRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const json_1 = require("../lib/json");
exports.textbooksRouter = (0, express_1.Router)();
// 获取教材树与每个单元题目数量
exports.textbooksRouter.get('/tree', async (req, res, next) => {
    try {
        const subject = typeof req.query.subject === 'string' ? req.query.subject : undefined;
        const edition = typeof req.query.edition === 'string' ? req.query.edition : '人教版';
        const grade = req.query.grade ? Number(req.query.grade) : undefined;
        const semester = req.query.semester ? Number(req.query.semester) : undefined;
        const nodes = await prisma_1.prisma.textbookNode.findMany({
            where: {
                ...(subject ? { subject } : {}),
                edition,
                ...(grade && Number.isFinite(grade) ? { grade } : {}),
                ...(semester && Number.isFinite(semester) ? { semester } : {}),
            },
            orderBy: [{ subject: 'asc' }, { semester: 'asc' }, { unitIndex: 'asc' }, { sortOrder: 'asc' }],
            include: {
                _count: {
                    select: {
                        questions: { where: { visibility: 'public' } },
                    },
                },
            },
        });
        res.json({
            edition,
            items: nodes.map((n) => ({
                id: n.id,
                subject: n.subject,
                edition: n.edition,
                grade: n.grade,
                semester: n.semester,
                unitIndex: n.unitIndex,
                title: n.title,
                questionCount: n._count.questions,
            })),
        });
    }
    catch (err) {
        next(err);
    }
});
exports.textbooksRouter.get('/nodes/:id/questions', async (req, res, next) => {
    try {
        const nodeId = req.params.id;
        const node = await prisma_1.prisma.textbookNode.findUnique({ where: { id: nodeId } });
        if (!node) {
            res.status(404).json({ code: 'NOT_FOUND', message: '教材单元不存在' });
            return;
        }
        const questions = await prisma_1.prisma.question.findMany({
            where: { textbookNodeId: nodeId, visibility: 'public' },
            include: { knowledgeTag: true },
            orderBy: { createdAt: 'asc' },
        });
        res.json({
            node,
            questions: questions.map((q) => (0, json_1.serializeQuestion)(q, false)),
        });
    }
    catch (err) {
        next(err);
    }
});
