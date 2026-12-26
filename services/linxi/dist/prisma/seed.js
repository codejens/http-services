"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config(process.env.ENV_FILE ? { path: process.env.ENV_FILE } : undefined);
const client_1 = require("@prisma/client");
const grade3Pep_1 = require("./seeds/grade3Pep");
const paperGrade3MathFinal2_1 = require("./seeds/paperGrade3MathFinal2");
const prisma = new client_1.PrismaClient();
async function main() {
    console.log('Seeding Linxi database...');
    // 1. 演示账号：学生 & 教师
    const student = await prisma.user.upsert({
        where: { openid: 'demo_student' },
        update: {},
        create: {
            openid: 'demo_student',
            platform: 'local',
            nickname: '小豆芽同学',
            role: 'student',
            grade: 3,
            textbookEdition: '人教版',
            membershipTier: 'free',
            parentPin: '1234',
        },
    });
    const teacher = await prisma.user.upsert({
        where: { openid: 'demo_teacher' },
        update: {},
        create: {
            openid: 'demo_teacher',
            platform: 'local',
            nickname: '林老师',
            role: 'teacher',
            grade: 3,
            textbookEdition: '人教版',
            membershipTier: 'pro',
            parentPin: '1234',
        },
    });
    // 2. 核心知识点标签（统计同类型错题 & 变式题引擎索引）
    const tagDefs = [
        {
            code: 'math_add_carry_2digit',
            subject: 'math',
            name: '两位数进位加法',
            category: '口算计算',
            description: '个位相加满十向十位进一的加法口算与笔算。',
        },
        {
            code: 'math_sub_borrow_2digit',
            subject: 'math',
            name: '两位数退位减法',
            category: '口算计算',
            description: '个位不够减向十位借一当十的减法口算与笔算。',
        },
        {
            code: 'math_mul_table',
            subject: 'math',
            name: '表内乘法与一位数乘',
            category: '口算计算',
            description: '乘法口诀熟练运用及两位数乘一位数进位计算。',
        },
        {
            code: 'math_word_compare',
            subject: 'math',
            name: '比多比少与倍数应用题',
            category: '应用题',
            description: '理解“比……多/少”“是……的几倍”的数量关系。',
        },
        {
            code: 'cn_polyphone',
            subject: 'chinese',
            name: '易错多音字辨析',
            category: '字词基础',
            description: '结合语境判断多音字的正确读音。',
        },
        {
            code: 'cn_confused_char',
            subject: 'chinese',
            name: '形近字与易错字',
            category: '字词基础',
            description: '区分字形相近汉字的偏旁与含义。',
        },
        {
            code: 'cn_word_collocation',
            subject: 'chinese',
            name: '词语搭配与近反义词',
            category: '字词基础',
            description: '掌握秋天主题常用词语搭配及近义词、反义词辨析。',
        },
        {
            code: 'en_vocab_greeting',
            subject: 'english',
            name: '日常问候与基础词汇',
            category: '词汇基础',
            description: '三年级英语上册第一单元打招呼用语与常用文具单词。',
        },
    ];
    const allTagDefs = [...tagDefs, ...grade3Pep_1.grade3TagDefs];
    const tags = {};
    for (const def of allTagDefs) {
        const tag = await prisma.knowledgeTag.upsert({
            where: { code: def.code },
            update: { name: def.name, category: def.category, description: def.description },
            create: def,
        });
        tags[def.code] = tag.id;
    }
    // 3. 教材单元树（人教版 三年级上下册，共 45 单元）
    for (const nd of grade3Pep_1.grade3NodeDefs) {
        await prisma.textbookNode.upsert({
            where: { id: nd.id },
            update: {
                subject: nd.subject,
                edition: nd.edition,
                grade: nd.grade,
                semester: nd.semester,
                unitIndex: nd.unitIndex,
                title: nd.title,
                sortOrder: nd.sortOrder,
            },
            create: nd,
        });
    }
    // 4. 结构化样板题（20 道）
    const questionDefs = [
        // 第二单元：进位加法 & 退位减法
        {
            id: 'q_math_add_1',
            subject: 'math',
            textbookNodeId: 'node_math_u2',
            knowledgeTagId: tags.math_add_carry_2digit,
            questionType: 'calc',
            difficulty: 1,
            expectedDurationSec: 15,
            stemJson: JSON.stringify({ text: '38 + 27 = ?', subText: '注意个位满十向十位进 1' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '65' }),
            analysis: '个位 8 + 7 = 15，写 5 进 1；十位 3 + 2 + 1 = 6，结果是 65。',
            templateCode: 'math_add_carry_2digit',
        },
        {
            id: 'q_math_add_2',
            subject: 'math',
            textbookNodeId: 'node_math_u2',
            knowledgeTagId: tags.math_add_carry_2digit,
            questionType: 'calc',
            difficulty: 1,
            expectedDurationSec: 15,
            stemJson: JSON.stringify({ text: '49 + 36 = ?', subText: '用自定义数字键盘输入答案' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '85' }),
            analysis: '个位 9 + 6 = 15，写 5 进 1；十位 4 + 3 + 1 = 8，结果是 85。',
            templateCode: 'math_add_carry_2digit',
        },
        {
            id: 'q_math_add_3',
            subject: 'math',
            textbookNodeId: 'node_math_u2',
            knowledgeTagId: tags.math_add_carry_2digit,
            questionType: 'calc',
            difficulty: 2,
            expectedDurationSec: 18,
            stemJson: JSON.stringify({ text: '57 + 28 = ?', subText: '先算个位，再算十位' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '85' }),
            analysis: '7 + 8 = 15，写 5 进 1；5 + 2 + 1 = 8，所以 57 + 28 = 85。',
            templateCode: 'math_add_carry_2digit',
        },
        {
            id: 'q_math_sub_1',
            subject: 'math',
            textbookNodeId: 'node_math_u2',
            knowledgeTagId: tags.math_sub_borrow_2digit,
            questionType: 'calc',
            difficulty: 1,
            expectedDurationSec: 18,
            stemJson: JSON.stringify({ text: '72 - 38 = ?', subText: '个位不够减，向十位借 1 当 10' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '34' }),
            analysis: '个位 12 - 8 = 4；十位借走 1 剩 6，6 - 3 = 3，结果是 34。',
            templateCode: 'math_sub_borrow_2digit',
        },
        {
            id: 'q_math_sub_2',
            subject: 'math',
            textbookNodeId: 'node_math_u2',
            knowledgeTagId: tags.math_sub_borrow_2digit,
            questionType: 'calc',
            difficulty: 2,
            expectedDurationSec: 20,
            stemJson: JSON.stringify({ text: '63 - 29 = ?', subText: '别忘记十位被借走了 1' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '34' }),
            analysis: '可以把 29 看作 30：63 - 30 + 1 = 34。',
            templateCode: 'math_sub_borrow_2digit',
        },
        {
            id: 'q_math_sub_3',
            subject: 'math',
            textbookNodeId: 'node_math_u2',
            knowledgeTagId: tags.math_sub_borrow_2digit,
            questionType: 'calc',
            difficulty: 2,
            expectedDurationSec: 20,
            stemJson: JSON.stringify({ text: '84 - 47 = ?', subText: '仔细检查十位退位' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '37' }),
            analysis: '个位 14 - 7 = 7；十位 7 - 4 = 3，所以 84 - 47 = 37。',
            templateCode: 'math_sub_borrow_2digit',
        },
        // 第四单元：进退位综合 & 应用题
        {
            id: 'q_math_word_1',
            subject: 'math',
            textbookNodeId: 'node_math_u4',
            knowledgeTagId: tags.math_word_compare,
            questionType: 'fill',
            difficulty: 2,
            expectedDurationSec: 40,
            stemJson: JSON.stringify({
                text: '小红折了 36 只千纸鹤，小明比小红多折 18 只。小明折了多少只？',
                subText: '只填写最终数字',
            }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '54', aliases: ['54只'] }),
            analysis: '求比 36 多 18 的数，用加法：36 + 18 = 54（只）。',
            templateCode: 'math_word_compare',
        },
        {
            id: 'q_math_word_2',
            subject: 'math',
            textbookNodeId: 'node_math_u4',
            knowledgeTagId: tags.math_word_compare,
            questionType: 'fill',
            difficulty: 2,
            expectedDurationSec: 45,
            stemJson: JSON.stringify({
                text: '果园里有苹果树 52 棵，梨树比苹果树少 17 棵。梨树有多少棵？',
                subText: '只填写最终数字',
            }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '35', aliases: ['35棵'] }),
            analysis: '求比 52 少 17 的数，用减法：52 - 17 = 35（棵）。',
            templateCode: 'math_word_compare',
        },
        {
            id: 'q_math_word_3',
            subject: 'math',
            textbookNodeId: 'node_math_u4',
            knowledgeTagId: tags.math_word_compare,
            questionType: 'fill',
            difficulty: 2,
            expectedDurationSec: 45,
            stemJson: JSON.stringify({
                text: '乐乐有 9 支彩色笔，朵朵的彩色笔是乐乐的 4 倍。朵朵有多少支？',
                subText: '只填写最终数字',
            }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '36', aliases: ['36支'] }),
            analysis: '求 9 的 4 倍是多少，用乘法：9 × 4 = 36（支）。',
            templateCode: 'math_word_compare',
        },
        {
            id: 'q_math_u4_add',
            subject: 'math',
            textbookNodeId: 'node_math_u4',
            knowledgeTagId: tags.math_add_carry_2digit,
            questionType: 'calc',
            difficulty: 2,
            expectedDurationSec: 18,
            stemJson: JSON.stringify({ text: '68 + 19 = ?', subText: '凑整法：先加 20 再减 1' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '87' }),
            analysis: '68 + 20 - 1 = 87。',
            templateCode: 'math_add_carry_2digit',
        },
        {
            id: 'q_math_u4_sub',
            subject: 'math',
            textbookNodeId: 'node_math_u4',
            knowledgeTagId: tags.math_sub_borrow_2digit,
            questionType: 'calc',
            difficulty: 2,
            expectedDurationSec: 20,
            stemJson: JSON.stringify({ text: '91 - 46 = ?', subText: '记得十位先减 1 再相减' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '45' }),
            analysis: '11 - 6 = 5，8 - 4 = 4，结果是 45。',
            templateCode: 'math_sub_borrow_2digit',
        },
        // 第六单元：多位数乘一位数
        {
            id: 'q_math_mul_1',
            subject: 'math',
            textbookNodeId: 'node_math_u6',
            knowledgeTagId: tags.math_mul_table,
            questionType: 'calc',
            difficulty: 1,
            expectedDurationSec: 12,
            stemJson: JSON.stringify({ text: '7 × 8 = ?', subText: '想一想乘法口诀' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '56' }),
            analysis: '七八五十六，所以 7 × 8 = 56。',
            templateCode: 'math_mul_table',
        },
        {
            id: 'q_math_mul_2',
            subject: 'math',
            textbookNodeId: 'node_math_u6',
            knowledgeTagId: tags.math_mul_table,
            questionType: 'calc',
            difficulty: 2,
            expectedDurationSec: 22,
            stemJson: JSON.stringify({ text: '24 × 3 = ?', subText: '可以拆成 20×3 + 4×3' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '72' }),
            analysis: '20 × 3 = 60，4 × 3 = 12，60 + 12 = 72。',
            templateCode: 'math_mul_2x1',
        },
        {
            id: 'q_math_mul_3',
            subject: 'math',
            textbookNodeId: 'node_math_u6',
            knowledgeTagId: tags.math_mul_table,
            questionType: 'calc',
            difficulty: 2,
            expectedDurationSec: 22,
            stemJson: JSON.stringify({ text: '16 × 4 = ?', subText: '先算个位 6×4 再加十位' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '64' }),
            analysis: '10 × 4 = 40，6 × 4 = 24，40 + 24 = 64。',
            templateCode: 'math_mul_2x1',
        },
        {
            id: 'q_math_mul_4',
            subject: 'math',
            textbookNodeId: 'node_math_u6',
            knowledgeTagId: tags.math_mul_table,
            questionType: 'calc',
            difficulty: 2,
            expectedDurationSec: 24,
            stemJson: JSON.stringify({ text: '18 × 5 = ?', subText: '先算 10×5 + 8×5' }),
            optionsJson: null,
            answerJson: JSON.stringify({ value: '90' }),
            analysis: '10 × 5 = 50，8 × 5 = 40，50 + 40 = 90。',
            templateCode: 'math_mul_2x1',
        },
        // 语文第一单元：多音字 & 形近字
        {
            id: 'q_cn_poly_1',
            subject: 'chinese',
            textbookNodeId: 'node_cn_u1',
            knowledgeTagId: tags.cn_polyphone,
            questionType: 'choice',
            difficulty: 1,
            expectedDurationSec: 15,
            stemJson: JSON.stringify({ text: '“暑假”中“假”字的正确读音是？', subText: '选出正确的拼音' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: 'jià' },
                { key: 'B', label: 'jiǎ' },
                { key: 'C', label: 'jiā' },
            ]),
            answerJson: JSON.stringify({ value: 'A' }),
            analysis: '表示“放假、假期”时，“假”读 jià；表示“真假”时读 jiǎ。',
            templateCode: 'cn_choice_shuffle',
        },
        {
            id: 'q_cn_poly_2',
            subject: 'chinese',
            textbookNodeId: 'node_cn_u1',
            knowledgeTagId: tags.cn_polyphone,
            questionType: 'choice',
            difficulty: 1,
            expectedDurationSec: 15,
            stemJson: JSON.stringify({ text: '“背诵”中“背”字的正确读音是？', subText: '注意动作含义' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: 'bēi' },
                { key: 'B', label: 'bèi' },
                { key: 'C', label: 'běi' },
            ]),
            answerJson: JSON.stringify({ value: 'B' }),
            analysis: '表示“用记忆读出”时读 bèi（背诵）；表示“用脊背驮”时读 bēi（背书包）。',
            templateCode: 'cn_choice_shuffle',
        },
        {
            id: 'q_cn_poly_3',
            subject: 'chinese',
            textbookNodeId: 'node_cn_u1',
            knowledgeTagId: tags.cn_polyphone,
            questionType: 'choice',
            difficulty: 2,
            expectedDurationSec: 16,
            stemJson: JSON.stringify({ text: '“圆圈”中“圈”字的正确读音是？', subText: '结合词语意思判断' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: 'quān' },
                { key: 'B', label: 'juàn' },
                { key: 'C', label: 'juān' },
            ]),
            answerJson: JSON.stringify({ value: 'A' }),
            analysis: '表示“环形”时读 quān；表示“羊圈、猪圈”时读 juàn。',
            templateCode: 'cn_choice_shuffle',
        },
        {
            id: 'q_cn_char_1',
            subject: 'chinese',
            textbookNodeId: 'node_cn_u1',
            knowledgeTagId: tags.cn_confused_char,
            questionType: 'choice',
            difficulty: 1,
            expectedDurationSec: 15,
            stemJson: JSON.stringify({ text: '下列词语书写完全正确的是？', subText: '仔细辨认偏旁部首' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: '绒球' },
                { key: 'B', label: '戒球' },
                { key: 'C', label: '线球（指毛绒）' },
            ]),
            answerJson: JSON.stringify({ value: 'A' }),
            analysis: '“绒”是绞丝旁，表示细软的毛；“戒”没有绞丝旁。',
            templateCode: 'cn_choice_shuffle',
        },
        {
            id: 'q_cn_char_2',
            subject: 'chinese',
            textbookNodeId: 'node_cn_u1',
            knowledgeTagId: tags.cn_confused_char,
            questionType: 'choice',
            difficulty: 2,
            expectedDurationSec: 18,
            stemJson: JSON.stringify({ text: '填上合适的字：“_____装打扮”', subText: '注意搭配含义' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: '穿' },
                { key: 'B', label: '川' },
                { key: 'C', label: '串' },
            ]),
            answerJson: JSON.stringify({ value: 'A' }),
            analysis: '“服装、穿着”对应的字是“穿”。',
            templateCode: 'cn_choice_shuffle',
        },
        // 语文第二单元：秋天的词语与句子
        {
            id: 'q_cn_u2_1',
            subject: 'chinese',
            textbookNodeId: 'node_cn_u2',
            knowledgeTagId: tags.cn_word_collocation,
            questionType: 'choice',
            difficulty: 1,
            expectedDurationSec: 15,
            stemJson: JSON.stringify({ text: '“秋高气_____”横线上应填？', subText: '选出描写秋天的常用词' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: '爽' },
                { key: 'B', label: '凉' },
                { key: 'C', label: '冷' },
            ]),
            answerJson: JSON.stringify({ value: 'A' }),
            analysis: '“秋高气爽”形容秋季晴空万里、天气清爽。',
            templateCode: 'cn_choice_shuffle',
        },
        {
            id: 'q_cn_u2_2',
            subject: 'chinese',
            textbookNodeId: 'node_cn_u2',
            knowledgeTagId: tags.cn_word_collocation,
            questionType: 'choice',
            difficulty: 1,
            expectedDurationSec: 16,
            stemJson: JSON.stringify({ text: '“凌乱”的近义词是？', subText: '结合课文《铺满金色巴掌的水泥道》' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: '整齐' },
                { key: 'B', label: '杂乱' },
                { key: 'C', label: '干净' },
            ]),
            answerJson: JSON.stringify({ value: 'B' }),
            analysis: '“凌乱”是不整齐、没有秩序的意思，近义词是“杂乱”，反义词是“整齐”。',
            templateCode: 'cn_choice_shuffle',
        },
        {
            id: 'q_cn_u2_3',
            subject: 'chinese',
            textbookNodeId: 'node_cn_u2',
            knowledgeTagId: tags.cn_word_collocation,
            questionType: 'choice',
            difficulty: 2,
            expectedDurationSec: 18,
            stemJson: JSON.stringify({ text: '下列词语搭配不恰当的是？', subText: '读一读看哪个说法别扭' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: '明朗的天空' },
                { key: 'B', label: '香甜的气味' },
                { key: 'C', label: '金黄的大海' },
            ]),
            answerJson: JSON.stringify({ value: 'C' }),
            analysis: '大海通常是“蔚蓝的”，而“金黄的”常用来搭配麦田、落叶等。',
            templateCode: 'cn_choice_shuffle',
        },
        // 英语第一单元：打招呼与文具词汇
        {
            id: 'q_en_u1_1',
            subject: 'english',
            textbookNodeId: 'node_en_u1',
            knowledgeTagId: tags.en_vocab_greeting,
            questionType: 'choice',
            difficulty: 1,
            expectedDurationSec: 15,
            stemJson: JSON.stringify({ text: '别人说“Hello! I\'m Sarah.”，你应该怎么回答？', subText: '选出最合适的问候语' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: 'Hi, Sarah!' },
                { key: 'B', label: 'Goodbye!' },
                { key: 'C', label: 'I have a pen.' },
            ]),
            answerJson: JSON.stringify({ value: 'A' }),
            analysis: '对方用 Hello 打招呼并自我介绍时，回应 “Hi, Sarah!” 最自然。',
            templateCode: 'cn_choice_shuffle',
        },
        {
            id: 'q_en_u1_2',
            subject: 'english',
            textbookNodeId: 'node_en_u1',
            knowledgeTagId: tags.en_vocab_greeting,
            questionType: 'choice',
            difficulty: 1,
            expectedDurationSec: 15,
            stemJson: JSON.stringify({ text: '单词 “pencil” 的中文意思是？', subText: '常见文具词汇' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: '橡皮' },
                { key: 'B', label: '铅笔' },
                { key: 'C', label: '尺子' },
            ]),
            answerJson: JSON.stringify({ value: 'B' }),
            analysis: 'pencil 是“铅笔”，eraser 是“橡皮”，ruler 是“尺子”。',
            templateCode: 'cn_choice_shuffle',
        },
        {
            id: 'q_en_u1_3',
            subject: 'english',
            textbookNodeId: 'node_en_u1',
            knowledgeTagId: tags.en_vocab_greeting,
            questionType: 'choice',
            difficulty: 1,
            expectedDurationSec: 15,
            stemJson: JSON.stringify({ text: '“I have a ruler.” 的意思是？', subText: '选出正确翻译' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: '我有一把尺子。' },
                { key: 'B', label: '我有一本书。' },
                { key: 'C', label: '我有一个书包。' },
            ]),
            answerJson: JSON.stringify({ value: 'A' }),
            analysis: 'I have 表示“我有”，ruler 是“尺子”。',
            templateCode: 'cn_choice_shuffle',
        },
        {
            id: 'q_en_u1_4',
            subject: 'english',
            textbookNodeId: 'node_en_u1',
            knowledgeTagId: tags.en_vocab_greeting,
            questionType: 'choice',
            difficulty: 2,
            expectedDurationSec: 16,
            stemJson: JSON.stringify({ text: '放学和同学道别，应该说？', subText: '日常交际用语' }),
            optionsJson: JSON.stringify([
                { key: 'A', label: 'What\'s your name?' },
                { key: 'B', label: 'Bye! See you!' },
                { key: 'C', label: 'Open your book.' },
            ]),
            answerJson: JSON.stringify({ value: 'B' }),
            analysis: '“Bye! See you!” 是“再见，回头见！”。',
            templateCode: 'cn_choice_shuffle',
        },
    ];
    const allQuestionDefs = [...questionDefs, ...(0, grade3Pep_1.buildGrade3Questions)(tags)];
    for (const q of allQuestionDefs) {
        await prisma.question.upsert({
            where: { id: q.id },
            update: {
                stemJson: q.stemJson,
                optionsJson: q.optionsJson,
                answerJson: q.answerJson,
                analysis: q.analysis,
                expectedDurationSec: q.expectedDurationSec,
                templateCode: q.templateCode,
            },
            create: {
                ...q,
                visibility: 'public',
            },
        });
    }
    // 5. 演示班级与家听词单
    const classroom = await prisma.classroom.upsert({
        where: { joinCode: '886622' },
        update: {},
        create: {
            id: 'cls_demo_3_1',
            name: '三年级（1）班',
            grade: 3,
            joinCode: '886622',
            teacherId: teacher.id,
        },
    });
    await prisma.classMember.upsert({
        where: { classId_userId: { classId: classroom.id, userId: student.id } },
        update: {},
        create: {
            classId: classroom.id,
            userId: student.id,
            studentName: student.nickname,
            role: 'student',
        },
    });
    const sampleDictation = await prisma.audioDictation.upsert({
        where: { id: 'dict_demo_u1' },
        update: {},
        create: {
            id: 'dict_demo_u1',
            userId: teacher.id,
            classId: classroom.id,
            visibility: 'class',
            title: '语文第1单元生字家听（示例词单）',
            subject: 'chinese',
            fileUrl: null,
            originalFilename: '示例词单-可自行导入MP3.mp3',
            durationSec: 40,
            repeatCount: 2,
            pauseSec: 5,
            shuffleMode: false,
            segmentsJson: JSON.stringify([
                { index: 1, startSec: 0, endSec: 8, text: '清晨' },
                { index: 2, startSec: 8, endSec: 16, text: '绒球' },
                { index: 3, startSec: 16, endSec: 24, text: '鲜艳' },
                { index: 4, startSec: 24, endSec: 32, text: '服装' },
                { index: 5, startSec: 32, endSec: 40, text: '安静' },
            ]),
        },
    });
    await prisma.assignment.upsert({
        where: { id: 'asgn_demo_1' },
        update: {},
        create: {
            id: 'asgn_demo_1',
            classId: classroom.id,
            teacherId: teacher.id,
            title: '本周数学进退位巩固 + 语文第1单元听写',
            description: '先完成第 2 单元 6 道进退位计算，再导入老师群里发的 MP3 完成 5 个生字听写。',
            textbookNodeId: 'node_math_u2',
            dictationId: sampleDictation.id,
            questionIdsJson: JSON.stringify([
                'q_math_add_1',
                'q_math_add_2',
                'q_math_sub_1',
                'q_math_sub_2',
            ]),
            dueAt: new Date(Date.now() + 2 * 86400_000),
        },
    });
    // 6. 押题密卷整卷（人教版三年级数学上册 期末押题密卷二）
    for (const sec of paperGrade3MathFinal2_1.paperFinal2Sections) {
        for (const pq of sec.questions) {
            const tagId = tags[pq.knowledgeTagCode] || tags.math_add_carry_2digit;
            await prisma.question.upsert({
                where: { id: pq.id },
                update: {
                    knowledgeTagId: tagId,
                    questionType: pq.questionType,
                    stemJson: JSON.stringify({
                        text: pq.stemText,
                        subText: pq.subText || undefined,
                        imageUrl: pq.imageUrl || null,
                    }),
                    optionsJson: pq.options ? JSON.stringify(pq.options) : null,
                    answerJson: JSON.stringify({
                        value: pq.answerValue,
                        ...(pq.aliases?.length ? { aliases: pq.aliases } : {}),
                        ...(pq.inputMode ? { inputMode: pq.inputMode } : {}),
                        ...(pq.referenceImageUrl ? { referenceImageUrl: pq.referenceImageUrl } : {}),
                    }),
                    analysis: pq.analysis,
                },
                create: {
                    id: pq.id,
                    subject: 'math',
                    knowledgeTagId: tagId,
                    questionType: pq.questionType,
                    difficulty: 2,
                    expectedDurationSec: pq.questionType === 'manual' ? 120 : 40,
                    stemJson: JSON.stringify({
                        text: pq.stemText,
                        subText: pq.subText || undefined,
                        imageUrl: pq.imageUrl || null,
                    }),
                    optionsJson: pq.options ? JSON.stringify(pq.options) : null,
                    answerJson: JSON.stringify({
                        value: pq.answerValue,
                        ...(pq.aliases?.length ? { aliases: pq.aliases } : {}),
                        ...(pq.inputMode ? { inputMode: pq.inputMode } : {}),
                        ...(pq.referenceImageUrl ? { referenceImageUrl: pq.referenceImageUrl } : {}),
                    }),
                    analysis: pq.analysis,
                    visibility: 'public',
                },
            });
        }
    }
    await prisma.examPaper.upsert({
        where: { id: paperGrade3MathFinal2_1.PAPER_FINAL2_ID },
        update: {
            title: paperGrade3MathFinal2_1.paperFinal2Meta.title,
            totalScore: paperGrade3MathFinal2_1.paperFinal2Meta.totalScore,
            durationSec: paperGrade3MathFinal2_1.paperFinal2Meta.durationSec,
            sectionsJson: JSON.stringify((0, paperGrade3MathFinal2_1.buildPaperFinal2SectionsJson)()),
            hasAnswerPdf: paperGrade3MathFinal2_1.paperFinal2Meta.hasAnswerPdf,
        },
        create: {
            ...paperGrade3MathFinal2_1.paperFinal2Meta,
            sectionsJson: JSON.stringify((0, paperGrade3MathFinal2_1.buildPaperFinal2SectionsJson)()),
            creatorId: teacher.id,
        },
    });
    console.log('Seed completed successfully.');
    console.log(`- Student demo openid: ${student.openid} (free tier)`);
    console.log(`- Teacher demo openid: ${teacher.openid}`);
    console.log(`- Classroom join code: ${classroom.joinCode}`);
}
main()
    .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
