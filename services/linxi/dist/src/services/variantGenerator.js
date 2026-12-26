"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasDynamicTemplate = hasDynamicTemplate;
exports.generateVariantQuestionsForTag = generateVariantQuestionsForTag;
exports.generateUnitExamQuestions = generateUnitExamQuestions;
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
function generateFractionIntro() {
    const mode = randInt(1, 4);
    if (mode === 1) {
        // 同分母加法
        const d = pick([5, 6, 7, 8, 9, 10]);
        const a = randInt(1, d - 2);
        const b = randInt(1, d - a);
        const sum = a + b;
        const aliases = sum === d ? ['1'] : undefined;
        return {
            stemText: `计算：${a}/${d} + ${b}/${d} = ?`,
            subText: '单元测验变式：同分母分数相加，分母不变',
            questionType: 'calc',
            expectedDurationSec: 18,
            options: null,
            answerValue: `${sum}/${d}`,
            aliases,
            analysis: `同分母分数相加，分母 ${d} 不变，分子 ${a} + ${b} = ${sum}，结果是 ${sum}/${d}${sum === d ? '（等于 1）' : ''}。`,
            templateCode: 'math_fraction_intro',
        };
    }
    if (mode === 2) {
        // 同分母减法
        const d = pick([5, 6, 7, 8, 9, 10]);
        const a = randInt(3, d - 1);
        const b = randInt(1, a - 1);
        const diff = a - b;
        return {
            stemText: `计算：${a}/${d} - ${b}/${d} = ?`,
            subText: '单元测验变式：同分母分数相减，分母不变',
            questionType: 'calc',
            expectedDurationSec: 18,
            options: null,
            answerValue: `${diff}/${d}`,
            analysis: `同分母分数相减，分母 ${d} 不变，分子 ${a} - ${b} = ${diff}，结果是 ${diff}/${d}。`,
            templateCode: 'math_fraction_intro',
        };
    }
    if (mode === 3) {
        // 1 减分数
        const d = pick([4, 5, 6, 7, 8, 9, 10]);
        const a = randInt(1, d - 1);
        const diff = d - a;
        return {
            stemText: `计算：1 - ${a}/${d} = ?`,
            subText: `单元测验变式：先把 1 看成 ${d}/${d}`,
            questionType: 'calc',
            expectedDurationSec: 20,
            options: null,
            answerValue: `${diff}/${d}`,
            analysis: `把 1 写成 ${d}/${d}，${d}/${d} - ${a}/${d} = ${diff}/${d}。`,
            templateCode: 'math_fraction_intro',
        };
    }
    // 几分之一比较大小（选择题）
    const d1 = randInt(2, 6);
    const d2 = randInt(d1 + 1, 10);
    const swap = Math.random() < 0.5;
    const left = swap ? d2 : d1;
    const right = swap ? d1 : d2;
    const bigger = Math.min(left, right);
    return {
        stemText: `1/${left} 和 1/${right} 相比，哪个分数更大？`,
        subText: '单元测验变式：分子相同，分母越小分数越大',
        questionType: 'choice',
        expectedDurationSec: 16,
        options: [
            { key: 'A', label: `1/${left} 更大` },
            { key: 'B', label: `1/${right} 更大` },
            { key: 'C', label: '一样大' },
        ],
        answerValue: left === bigger ? 'A' : 'B',
        analysis: `分子都是 1，分母越小每份越大，所以 1/${bigger} 更大。`,
        templateCode: 'math_fraction_intro',
    };
}
function generateTimeHms() {
    const mode = randInt(1, 3);
    if (mode === 1) {
        const mins = randInt(2, 8);
        return {
            stemText: `${mins} 分 =（  ）秒`,
            subText: '单元测验变式：1 分 = 60 秒',
            questionType: 'fill',
            expectedDurationSec: 16,
            options: null,
            answerValue: String(mins * 60),
            aliases: [`${mins * 60}秒`],
            analysis: `1 分 = 60 秒，${mins} 分 = ${mins} × 60 = ${mins * 60} 秒。`,
            templateCode: 'math_time_hms',
        };
    }
    if (mode === 2) {
        const hours = randInt(2, 6);
        return {
            stemText: `${hours} 时 =（  ）分`,
            subText: '单元测验变式：1 时 = 60 分',
            questionType: 'fill',
            expectedDurationSec: 16,
            options: null,
            answerValue: String(hours * 60),
            aliases: [`${hours * 60}分`],
            analysis: `1 时 = 60 分，${hours} 时 = ${hours} × 60 = ${hours * 60} 分。`,
            templateCode: 'math_time_hms',
        };
    }
    const startH = randInt(7, 16);
    const startM = pick([5, 10, 15, 20, 25, 30]);
    const elapsed = pick([15, 20, 25, 30, 35, 40, 45]);
    const totalM = startH * 60 + startM + elapsed;
    const endH = Math.floor(totalM / 60);
    const endM = totalM % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return {
        stemText: `从 ${startH}:${pad(startM)} 到 ${endH}:${pad(endM)}，经过了多少分钟？`,
        subText: '单元测验变式：只填写数字',
        questionType: 'fill',
        expectedDurationSec: 25,
        options: null,
        answerValue: String(elapsed),
        aliases: [`${elapsed}分`, `${elapsed}分钟`],
        analysis: `从 ${startH}:${pad(startM)} 到 ${endH}:${pad(endM)}，共经过 ${elapsed} 分钟。`,
        templateCode: 'math_time_hms',
    };
}
function generateMeasureUnit() {
    const specs = [
        { from: '千米', to: '米', factor: 1000, min: 2, max: 9 },
        { from: '米', to: '厘米', factor: 100, min: 2, max: 9 },
        { from: '分米', to: '厘米', factor: 10, min: 3, max: 18 },
        { from: '吨', to: '千克', factor: 1000, min: 2, max: 8 },
        { from: '千克', to: '克', factor: 1000, min: 2, max: 7 },
    ];
    const s = pick(specs);
    const n = randInt(s.min, s.max);
    const ans = n * s.factor;
    return {
        stemText: `${n} ${s.from} =（  ）${s.to}`,
        subText: `单元测验变式：1 ${s.from} = ${s.factor} ${s.to}`,
        questionType: 'fill',
        expectedDurationSec: 15,
        options: null,
        answerValue: String(ans),
        aliases: [`${ans}${s.to}`],
        analysis: `因为 1 ${s.from} = ${s.factor} ${s.to}，所以 ${n} ${s.from} = ${ans} ${s.to}。`,
        templateCode: 'math_measure_unit',
    };
}
function generateTimesRelation() {
    const mode = randInt(1, 2);
    if (mode === 1) {
        const a = randInt(4, 12);
        const k = randInt(2, 7);
        const ans = a * k;
        return {
            stemText: `红花有 ${a} 朵，黄花的朵数是红花的 ${k} 倍，黄花有多少朵？`,
            subText: '单元测验变式：求一个数的几倍是多少用乘法',
            questionType: 'fill',
            expectedDurationSec: 22,
            options: null,
            answerValue: String(ans),
            aliases: [`${ans}朵`],
            analysis: `求 ${a} 的 ${k} 倍是多少：${a} × ${k} = ${ans}（朵）。`,
            templateCode: 'math_times_relation',
        };
    }
    const small = randInt(3, 9);
    const k = randInt(2, 8);
    const big = small * k;
    return {
        stemText: `苹果有 ${big} 个，梨有 ${small} 个，苹果的个数是梨的几倍？`,
        subText: '单元测验变式：求一个数是另一个数的几倍用除法',
        questionType: 'fill',
        expectedDurationSec: 22,
        options: null,
        answerValue: String(k),
        aliases: [`${k}倍`],
        analysis: `求 ${big} 是 ${small} 的几倍：${big} ÷ ${small} = ${k}。`,
        templateCode: 'math_times_relation',
    };
}
function generatePerimeter() {
    if (randInt(1, 2) === 1) {
        const l = randInt(5, 16);
        const w = randInt(2, l - 1);
        const p = (l + w) * 2;
        return {
            stemText: `一个长方形长 ${l} 厘米、宽 ${w} 厘米，它的周长是多少厘米？`,
            subText: '单元测验变式：长方形周长 = (长 + 宽) × 2',
            questionType: 'fill',
            expectedDurationSec: 24,
            options: null,
            answerValue: String(p),
            aliases: [`${p}厘米`],
            analysis: `(${l} + ${w}) × 2 = ${l + w} × 2 = ${p}（厘米）。`,
            templateCode: 'math_perimeter',
        };
    }
    const side = randInt(3, 15);
    const p = side * 4;
    return {
        stemText: `一个正方形边长是 ${side} 分米，它的周长是多少分米？`,
        subText: '单元测验变式：正方形周长 = 边长 × 4',
        questionType: 'fill',
        expectedDurationSec: 20,
        options: null,
        answerValue: String(p),
        aliases: [`${p}分米`],
        analysis: `${side} × 4 = ${p}（分米）。`,
        templateCode: 'math_perimeter',
    };
}
function generateSetOverlap() {
    const a = randInt(6, 15);
    const b = randInt(6, 15);
    const overlap = randInt(2, Math.min(a, b) - 2);
    const total = a + b - overlap;
    return {
        stemText: `参加跳绳的有 ${a} 人，参加踢毽子的有 ${b} 人，两项都参加的有 ${overlap} 人，一共有多少人参加？`,
        subText: '单元测验变式：注意减去重复计算的人数',
        questionType: 'fill',
        expectedDurationSec: 28,
        options: null,
        answerValue: String(total),
        aliases: [`${total}人`],
        analysis: `${a} + ${b} - ${overlap} = ${total}（人）。`,
        templateCode: 'math_set_overlap',
    };
}
function generateArea() {
    if (randInt(1, 2) === 1) {
        const l = randInt(4, 15);
        const w = randInt(2, l - 1);
        const area = l * w;
        return {
            stemText: `一个长方形长 ${l} 米、宽 ${w} 米，它的面积是多少平方米？`,
            subText: '单元测验变式：长方形面积 = 长 × 宽',
            questionType: 'fill',
            expectedDurationSec: 20,
            options: null,
            answerValue: String(area),
            aliases: [`${area}平方米`],
            analysis: `${l} × ${w} = ${area}（平方米）。`,
            templateCode: 'math_area',
        };
    }
    const side = randInt(3, 12);
    const area = side * side;
    return {
        stemText: `一个正方形边长是 ${side} 厘米，它的面积是多少平方厘米？`,
        subText: '单元测验变式：正方形面积 = 边长 × 边长',
        questionType: 'fill',
        expectedDurationSec: 20,
        options: null,
        answerValue: String(area),
        aliases: [`${area}平方厘米`],
        analysis: `${side} × ${side} = ${area}（平方厘米）。`,
        templateCode: 'math_area',
    };
}
function generateDecimalIntro() {
    const fmt = (tenths) => `${Math.floor(tenths / 10)}.${tenths % 10}`;
    if (randInt(1, 2) === 1) {
        const a = randInt(11, 69);
        const b = randInt(11, 29);
        const sum = a + b;
        return {
            stemText: `计算：${fmt(a)} + ${fmt(b)} = ?`,
            subText: '单元测验变式：小数点对齐再相加',
            questionType: 'calc',
            expectedDurationSec: 22,
            options: null,
            answerValue: fmt(sum),
            analysis: `小数点对齐，${fmt(a)} + ${fmt(b)} = ${fmt(sum)}。`,
            templateCode: 'math_decimal_intro',
        };
    }
    const a = randInt(35, 95);
    const b = randInt(11, a - 5);
    const diff = a - b;
    return {
        stemText: `计算：${fmt(a)} - ${fmt(b)} = ?`,
        subText: '单元测验变式：小数点对齐再相减',
        questionType: 'calc',
        expectedDurationSec: 22,
        options: null,
        answerValue: fmt(diff),
        analysis: `小数点对齐，${fmt(a)} - ${fmt(b)} = ${fmt(diff)}。`,
        templateCode: 'math_decimal_intro',
    };
}
function generatePairing() {
    const tops = randInt(2, 5);
    const bottoms = randInt(2, 6);
    const ans = tops * bottoms;
    return {
        stemText: `小美有 ${tops} 件不同的上衣和 ${bottoms} 条不同的裤子，每次选一件上衣和一条裤子搭配，一共有多少种不同的穿法？`,
        subText: '单元测验变式：有序搭配用乘法',
        questionType: 'fill',
        expectedDurationSec: 22,
        options: null,
        answerValue: String(ans),
        aliases: [`${ans}种`],
        analysis: `每件上衣都可以搭配 ${bottoms} 条裤子，${tops} × ${bottoms} = ${ans}（种）。`,
        templateCode: 'math_pairing',
    };
}
const DYNAMIC_TEMPLATE_CODES = new Set([
    'math_add_carry_2digit',
    'math_add_carry_3digit',
    'math_sub_borrow_2digit',
    'math_sub_borrow_3digit',
    'math_mul_table',
    'math_mul_2x1',
    'math_div_1digit',
    'math_mul_2x2',
    'math_word_compare',
    'math_fraction_intro',
    'math_time_hms',
    'math_measure_unit',
    'math_times_relation',
    'math_perimeter',
    'math_set_overlap',
    'math_area',
    'math_decimal_intro',
    'math_pairing',
]);
function hasDynamicTemplate(templateCode) {
    return DYNAMIC_TEMPLATE_CODES.has(templateCode);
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
        case 'math_fraction_intro':
            return generateFractionIntro();
        case 'math_time_hms':
            return generateTimeHms();
        case 'math_measure_unit':
            return generateMeasureUnit();
        case 'math_times_relation':
            return generateTimesRelation();
        case 'math_perimeter':
            return generatePerimeter();
        case 'math_set_overlap':
            return generateSetOverlap();
        case 'math_area':
            return generateArea();
        case 'math_decimal_intro':
            return generateDecimalIntro();
        case 'math_pairing':
            return generatePairing();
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
    const templateCode = existingPublic.find((q) => q.templateCode && hasDynamicTemplate(q.templateCode))?.templateCode ||
        tag.code;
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
function shuffleArray(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}
async function generateUnitExamQuestions(params) {
    const pool = await prisma_1.prisma.question.findMany({
        where: { textbookNodeId: params.textbookNodeId, visibility: 'public' },
        include: { knowledgeTag: true },
        take: 200,
    });
    if (pool.length === 0)
        return [];
    const excludeStemTexts = new Set();
    const dynamicTagIds = [];
    const seenTagIds = new Set();
    for (const q of pool) {
        const stem = (0, json_1.safeJsonParse)(q.stemJson, { text: '' });
        if (stem.text)
            excludeStemTexts.add(stem.text);
        const isDynamic = hasDynamicTemplate(q.templateCode || '') || hasDynamicTemplate(q.knowledgeTag.code);
        if (isDynamic && !seenTagIds.has(q.knowledgeTagId)) {
            seenTagIds.add(q.knowledgeTagId);
            dynamicTagIds.push(q.knowledgeTagId);
        }
    }
    if (dynamicTagIds.length > 0) {
        const targetCount = Math.min(Math.max(pool.length, 5), params.limit);
        const counts = new Array(dynamicTagIds.length).fill(0);
        for (let i = 0; i < targetCount; i++) {
            counts[i % dynamicTagIds.length] += 1;
        }
        const generated = [];
        for (let i = 0; i < dynamicTagIds.length; i++) {
            if (counts[i] <= 0)
                continue;
            const res = await generateVariantQuestionsForTag({
                userId: params.userId,
                knowledgeTagId: dynamicTagIds[i],
                count: counts[i],
                excludeStemTexts: Array.from(excludeStemTexts),
            });
            for (const q of res.questions) {
                generated.push(q);
                const stem = (0, json_1.safeJsonParse)(q.stemJson, { text: '' });
                if (stem.text)
                    excludeStemTexts.add(stem.text);
            }
        }
        return shuffleArray(generated);
    }
    // 非数学动态模板（如语文/英语）：打乱题序并打乱选择题选项顺序后持久化为 private
    const selected = shuffleArray(pool).slice(0, params.limit);
    const persistedQuestions = [];
    for (const q of selected) {
        const opts = (0, json_1.safeJsonParse)(q.optionsJson, []);
        if (opts.length <= 1) {
            persistedQuestions.push(q);
            continue;
        }
        const answerObj = (0, json_1.safeJsonParse)(q.answerJson, {
            value: '',
        });
        const correctLabel = opts.find((o) => o.key === answerObj.value)?.label;
        const labels = shuffleArray(opts.map((o) => o.label));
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
    return persistedQuestions;
}
