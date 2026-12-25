"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateVariantQuestionsForTag = generateVariantQuestionsForTag;
const prisma_1 = require("../lib/prisma");
const json_1 = require("../lib/json");
function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}
function pick(items) {
    return items[Math.floor(Math.random() * items.length)];
}
function generateCarryAdd2Digit() {
    // 保证个位相加 >= 10，必触发进位
    const a1 = randInt(1, 7);
    const a0 = randInt(3, 9);
    const b1 = randInt(1, Math.min(8 - a1, 6));
    const b0 = randInt(Math.max(10 - a0, 2), 9);
    const a = a1 * 10 + a0;
    const b = b1 * 10 + b0;
    const sum = a + b;
    const onesSum = a0 + b0;
    return {
        stemText: `${a} + ${b} = ?`,
        subText: '变式巩固：注意个位满十向十位进 1',
        questionType: 'calc',
        expectedDurationSec: 15,
        options: null,
        answerValue: String(sum),
        analysis: `个位 ${a0} + ${b0} = ${onesSum}，写 ${onesSum % 10} 进 1；十位 ${a1} + ${b1} + 1 = ${a1 + b1 + 1}，结果是 ${sum}。`,
        templateCode: 'math_add_carry_2digit',
    };
}
function generateCarryAdd3Digit() {
    const a = randInt(125, 489);
    const b0 = randInt(Math.max(10 - (a % 10), 2), 9);
    const b = randInt(11, 38) * 10 + b0;
    const sum = a + b;
    return {
        stemText: `${a} + ${b} = ?`,
        subText: '变式巩固：三位数进位加法，注意对齐数位',
        questionType: 'calc',
        expectedDurationSec: 28,
        options: null,
        answerValue: String(sum),
        analysis: `先算个位 ${a % 10} + ${b % 10} = ${(a % 10) + (b % 10)} 进 1，再逐位相加得到 ${sum}。`,
        templateCode: 'math_add_carry_3digit',
    };
}
function generateBorrowSub2Digit() {
    // 保证被减数个位 < 减数个位，必触发退位
    const a0 = randInt(1, 6);
    const b0 = randInt(a0 + 2, 9);
    const a1 = randInt(5, 9);
    const b1 = randInt(1, a1 - 2);
    const a = a1 * 10 + a0;
    const b = b1 * 10 + b0;
    const diff = a - b;
    return {
        stemText: `${a} - ${b} = ?`,
        subText: '变式巩固：个位不够减，向十位借 1 当 10',
        questionType: 'calc',
        expectedDurationSec: 18,
        options: null,
        answerValue: String(diff),
        analysis: `个位 ${a0 + 10} - ${b0} = ${a0 + 10 - b0}；十位借走 1 剩 ${a1 - 1}，${a1 - 1} - ${b1} = ${a1 - 1 - b1}，结果是 ${diff}。`,
        templateCode: 'math_sub_borrow_2digit',
    };
}
function generateBorrowSub3Digit() {
    // 保证被减数与减数均为三位数且个位或十位需要退位，结果 > 0
    const a2 = randInt(4, 9);
    const b2 = randInt(1, a2 - 2);
    const a0 = randInt(0, 6);
    const b0 = randInt(a0 + 2, 9);
    const a1 = randInt(0, 8);
    const b1 = randInt(0, 8);
    const a = a2 * 100 + a1 * 10 + a0;
    const b = b2 * 100 + b1 * 10 + b0;
    const diff = a - b;
    return {
        stemText: `${a} - ${b} = ?`,
        subText: '变式巩固：三位数退位减法，注意逐位借 1',
        questionType: 'calc',
        expectedDurationSec: 30,
        options: null,
        answerValue: String(diff),
        analysis: `个位 ${a0 + 10} - ${b0} = ${a0 + 10 - b0}（向十位借 1），再依次计算十位和百位，结果是 ${diff}。`,
        templateCode: 'math_sub_borrow_3digit',
    };
}
function generateMulTable() {
    const a = randInt(3, 9);
    const b = randInt(4, 9);
    return {
        stemText: `${a} × ${b} = ?`,
        subText: '变式巩固：想一想对应的乘法口诀',
        questionType: 'calc',
        expectedDurationSec: 12,
        options: null,
        answerValue: String(a * b),
        analysis: `根据乘法口诀，${a} × ${b} = ${a * b}。`,
        templateCode: 'math_mul_table',
    };
}
function generateMul2x1() {
    const a = randInt(12, 39);
    const b = randInt(2, 6);
    const tens = Math.floor(a / 10) * 10;
    const ones = a % 10;
    const ans = a * b;
    return {
        stemText: `${a} × ${b} = ?`,
        subText: `变式巩固：可拆成 ${tens}×${b} + ${ones}×${b}`,
        questionType: 'calc',
        expectedDurationSec: 24,
        options: null,
        answerValue: String(ans),
        analysis: `${tens} × ${b} = ${tens * b}，${ones} × ${b} = ${ones * b}，${tens * b} + ${ones * b} = ${ans}。`,
        templateCode: 'math_mul_2x1',
    };
}
function generateDiv1Digit() {
    // 保证整除无余数
    const divisor = randInt(2, 9);
    const quotient = randInt(11, 24);
    const dividend = divisor * quotient;
    return {
        stemText: `${dividend} ÷ ${divisor} = ?`,
        subText: '变式巩固：除数是一位数的整除口算',
        questionType: 'calc',
        expectedDurationSec: 20,
        options: null,
        answerValue: String(quotient),
        analysis: `因为 ${quotient} × ${divisor} = ${dividend}，所以 ${dividend} ÷ ${divisor} = ${quotient}。`,
        templateCode: 'math_div_1digit',
    };
}
function generateMul2x2() {
    const a = randInt(12, 29);
    const b = randInt(11, 19);
    const ans = a * b;
    const bOnes = b % 10;
    return {
        stemText: `${a} × ${b} = ?`,
        subText: `变式巩固：可拆成 ${a}×10 + ${a}×${bOnes}`,
        questionType: 'calc',
        expectedDurationSec: 35,
        options: null,
        answerValue: String(ans),
        analysis: `${a} × 10 = ${a * 10}，${a} × ${bOnes} = ${a * bOnes}，相加得到 ${ans}。`,
        templateCode: 'math_mul_2x2',
    };
}
function generateWordCompare() {
    const namesA = ['小宇', '小星', '小晴', '昊昊', '朵朵'];
    const namesB = ['乐乐', '欣欣', '明明', '小禾', '天天'];
    const items = [
        { name: '贴纸', unit: '张' },
        { name: '故事书', unit: '本' },
        { name: '纸鹤', unit: '只' },
        { name: '小红花', unit: '朵' },
    ];
    const nA = pick(namesA);
    const nB = pick(namesB);
    const item = pick(items);
    const mode = randInt(1, 3);
    if (mode === 1) {
        const base = randInt(24, 58);
        const delta = randInt(13, 29);
        const ans = base + delta;
        return {
            stemText: `${nA}有 ${base} ${item.unit}${item.name}，${nB}比${nA}多 ${delta} ${item.unit}。${nB}有多少${item.unit}${item.name}？`,
            subText: '变式巩固：只填写最终数字',
            questionType: 'fill',
            expectedDurationSec: 40,
            options: null,
            answerValue: String(ans),
            aliases: [`${ans}${item.unit}`],
            analysis: `“比${nA}多 ${delta} ${item.unit}”用加法：${base} + ${delta} = ${ans}（${item.unit}）。`,
            templateCode: 'math_word_compare',
        };
    }
    if (mode === 2) {
        const base = randInt(46, 85);
        const delta = randInt(14, 29);
        const ans = base - delta;
        return {
            stemText: `${nA}收集了 ${base} ${item.unit}${item.name}，${nB}比${nA}少 ${delta} ${item.unit}。${nB}收集了多少${item.unit}？`,
            subText: '变式巩固：只填写最终数字',
            questionType: 'fill',
            expectedDurationSec: 42,
            options: null,
            answerValue: String(ans),
            aliases: [`${ans}${item.unit}`],
            analysis: `“比${nA}少 ${delta} ${item.unit}”用减法：${base} - ${delta} = ${ans}（${item.unit}）。`,
            templateCode: 'math_word_compare',
        };
    }
    const base = randInt(6, 12);
    const factor = randInt(3, 6);
    const ans = base * factor;
    return {
        stemText: `${nA}有 ${base} ${item.unit}${item.name}，${nB}的数量是${nA}的 ${factor} 倍。${nB}有多少${item.unit}？`,
        subText: '变式巩固：只填写最终数字',
        questionType: 'fill',
        expectedDurationSec: 42,
        options: null,
        answerValue: String(ans),
        aliases: [`${ans}${item.unit}`],
        analysis: `求 ${base} 的 ${factor} 倍是多少，用乘法：${base} × ${factor} = ${ans}（${item.unit}）。`,
        templateCode: 'math_word_compare',
    };
}
function generateDraftByTemplate(templateCode) {
    switch (templateCode) {
        case 'math_add_carry_2digit':
            return generateCarryAdd2Digit();
        case 'math_add_carry_3digit':
            return generateCarryAdd3Digit();
        case 'math_sub_borrow_2digit':
            return generateBorrowSub2Digit();
        case 'math_sub_borrow_3digit':
            return generateBorrowSub3Digit();
        case 'math_mul_table':
            return generateMulTable();
        case 'math_mul_2x1':
            return generateMul2x1();
        case 'math_div_1digit':
            return generateDiv1Digit();
        case 'math_mul_2x2':
            return generateMul2x2();
        case 'math_word_compare':
            return generateWordCompare();
        default:
            return null;
    }
}
async function generateVariantQuestionsForTag(params) {
    const tag = await prisma_1.prisma.knowledgeTag.findUnique({ where: { id: params.knowledgeTagId } });
    if (!tag) {
        throw new Error('知识点不存在');
    }
    const count = Math.min(Math.max(params.count, 1), 10);
    const existingPublic = await prisma_1.prisma.question.findMany({
        where: { knowledgeTagId: tag.id, visibility: 'public' },
        select: { stemJson: true, templateCode: true, textbookNodeId: true },
    });
    const excluded = new Set(params.excludeStemTexts ?? []);
    for (const row of existingPublic) {
        const stem = (0, json_1.safeJsonParse)(row.stemJson, { text: '' });
        if (stem.text)
            excluded.add(stem.text);
    }
    const templateCode = existingPublic.find((q) => q.templateCode)?.templateCode || tag.code;
    const textbookNodeId = existingPublic.find((q) => q.textbookNodeId)?.textbookNodeId ?? null;
    // 若支持动态数学模板生成，生成不重复的新数值变式题并持久化为 private
    const sampleDraft = generateDraftByTemplate(templateCode);
    if (sampleDraft) {
        const createdIds = [];
        const seen = new Set(excluded);
        let attempts = 0;
        while (createdIds.length < count && attempts < count * 12) {
            attempts++;
            const draft = generateDraftByTemplate(templateCode);
            if (seen.has(draft.stemText))
                continue;
            seen.add(draft.stemText);
            const q = await prisma_1.prisma.question.create({
                data: {
                    subject: tag.subject,
                    textbookNodeId,
                    knowledgeTagId: tag.id,
                    questionType: draft.questionType,
                    difficulty: 2,
                    expectedDurationSec: draft.expectedDurationSec,
                    stemJson: JSON.stringify({ text: draft.stemText, subText: draft.subText }),
                    optionsJson: draft.options ? JSON.stringify(draft.options) : null,
                    answerJson: JSON.stringify({ value: draft.answerValue, aliases: draft.aliases }),
                    analysis: draft.analysis,
                    templateCode: draft.templateCode,
                    visibility: 'private',
                    creatorId: params.userId,
                },
                include: { knowledgeTag: true },
            });
            createdIds.push(q.id);
        }
        const questions = await prisma_1.prisma.question.findMany({
            where: { id: { in: createdIds } },
            include: { knowledgeTag: true },
        });
        return { tag, questions, generatedType: 'dynamic_math' };
    }
    // 语文/英语等非公式模板：按同考点抽取公开题并打乱选项顺序后持久化为 private，确保判分一致
    const pool = await prisma_1.prisma.question.findMany({
        where: { knowledgeTagId: tag.id, visibility: 'public' },
        include: { knowledgeTag: true },
        take: count,
    });
    const persistedQuestions = [];
    for (const q of pool) {
        const opts = (0, json_1.safeJsonParse)(q.optionsJson, []);
        if (opts.length <= 1) {
            persistedQuestions.push(q);
            continue;
        }
        const answerObj = (0, json_1.safeJsonParse)(q.answerJson, { value: '' });
        const correctLabel = opts.find((o) => o.key === answerObj.value)?.label;
        const labels = [...opts.map((o) => o.label)].sort(() => Math.random() - 0.5);
        const keys = ['A', 'B', 'C', 'D'];
        const newOpts = labels.map((label, idx) => ({ key: keys[idx] || String(idx + 1), label }));
        const newCorrectKey = newOpts.find((o) => o.label === correctLabel)?.key ?? answerObj.value;
        const created = await prisma_1.prisma.question.create({
            data: {
                subject: q.subject,
                textbookNodeId: q.textbookNodeId,
                knowledgeTagId: q.knowledgeTagId,
                questionType: q.questionType,
                difficulty: q.difficulty,
                expectedDurationSec: q.expectedDurationSec,
                stemJson: q.stemJson,
                optionsJson: JSON.stringify(newOpts),
                answerJson: JSON.stringify({ value: newCorrectKey }),
                analysis: q.analysis,
                templateCode: q.templateCode,
                visibility: 'private',
                creatorId: params.userId,
            },
            include: { knowledgeTag: true },
        });
        persistedQuestions.push(created);
    }
    return { tag, questions: persistedQuestions, generatedType: 'shuffled_bank' };
}
