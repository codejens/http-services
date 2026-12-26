"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.grade3NodeDefs = exports.grade3TagDefs = void 0;
exports.buildGrade3Questions = buildGrade3Questions;
const opt = (a, b, c) => JSON.stringify([
    { key: 'A', label: a },
    { key: 'B', label: b },
    { key: 'C', label: c },
]);
const choice = (id, subject, textbookNodeId, knowledgeTagId, text, subText, options, answer, analysis, difficulty = 1, expectedDurationSec = 16) => ({
    id,
    subject,
    textbookNodeId,
    knowledgeTagId,
    questionType: 'choice',
    difficulty,
    expectedDurationSec,
    stemJson: JSON.stringify({ text, subText }),
    optionsJson: opt(options[0], options[1], options[2]),
    answerJson: JSON.stringify({ value: answer }),
    analysis,
    templateCode: 'cn_choice_shuffle',
});
const numQ = (id, textbookNodeId, knowledgeTagId, questionType, text, subText, value, analysis, templateCode = null, aliases, difficulty = 1, expectedDurationSec = 20) => ({
    id,
    subject: 'math',
    textbookNodeId,
    knowledgeTagId,
    questionType,
    difficulty,
    expectedDurationSec,
    stemJson: JSON.stringify({ text, subText }),
    optionsJson: null,
    answerJson: JSON.stringify(aliases ? { value, aliases } : { value }),
    analysis,
    templateCode,
});
exports.grade3TagDefs = [
    // 数学新增考点
    { code: 'math_time_hms', subject: 'math', name: '时分秒换算与经过时间', category: '计量与时间', description: '掌握 1 时 = 60 分、1 分 = 60 秒及简单经过时间计算。' },
    { code: 'math_measure_unit', subject: 'math', name: '长度与质量单位换算', category: '计量与时间', description: '掌握毫米、厘米、分米、米、千米与克、千克、吨的换算。' },
    { code: 'math_times_relation', subject: 'math', name: '倍的认识与应用', category: '应用题', description: '理解“求一个数是另一个数的几倍”和“求一个数的几倍是多少”。' },
    { code: 'math_perimeter', subject: 'math', name: '长方形与正方形周长', category: '图形与几何', description: '长方形周长 = (长 + 宽) × 2，正方形周长 = 边长 × 4。' },
    { code: 'math_fraction_intro', subject: 'math', name: '分数的初步认识与计算', category: '数与代数', description: '认识几分之一、几分之几及同分母分数加减。' },
    { code: 'math_set_overlap', subject: 'math', name: '集合与重叠问题', category: '数学广角', description: '用维恩图解决重复计数问题。' },
    { code: 'math_direction', subject: 'math', name: '位置与方向辨认', category: '图形与几何', description: '辨认东、南、西、北及东北、西北、东南、西南八个方向。' },
    { code: 'math_div_1digit', subject: 'math', name: '除数是一位数的除法', category: '口算计算', description: '两位数、三位数除以一位数的口算与笔算。' },
    { code: 'math_stat_table', subject: 'math', name: '复式统计表读表', category: '统计与概率', description: '读懂复式统计表并计算合计与比较数据。' },
    { code: 'math_mul_2x2', subject: 'math', name: '两位数乘两位数', category: '口算计算', description: '两位数乘两位数的拆分口算与笔算。' },
    { code: 'math_area', subject: 'math', name: '长方形与正方形面积', category: '图形与几何', description: '长方形面积 = 长 × 宽，正方形面积 = 边长 × 边长，以及面积单位换算。' },
    { code: 'math_calendar', subject: 'math', name: '年月日与24时计时法', category: '计量与时间', description: '大小月天数、平年闰年判断及 24 时计时法换算。' },
    { code: 'math_decimal_intro', subject: 'math', name: '小数的初步认识与加减', category: '数与代数', description: '小数读法、大小比较及一位小数加减法。' },
    { code: 'math_pairing', subject: 'math', name: '搭配与排列组合', category: '数学广角', description: '用有序思考解决穿衣、组数等简单搭配问题。' },
    // 语文新增考点
    { code: 'cn_reading_fairy', subject: 'chinese', name: '童话理解与字词积累', category: '阅读理解', description: '理解童话课文内容、人物品质与常用字词。' },
    { code: 'cn_reading_predict', subject: 'chinese', name: '预测策略与口语字词', category: '阅读理解', description: '运用线索合理预测故事情节及字词辨析。' },
    { code: 'cn_observe_nature', subject: 'chinese', name: '留心观察与描写积累', category: '字词基础', description: '掌握观察类课文重点词语、动词搭配与句式。' },
    { code: 'cn_scenery_poem', subject: 'chinese', name: '古诗文与祖国山河', category: '古诗文积累', description: '背诵与理解三年级描写山河的古诗名句。' },
    { code: 'cn_nature_sound', subject: 'chinese', name: '拟声词与自然描写', category: '字词基础', description: '积累拟声词、比喻拟人修辞及课文常识。' },
    { code: 'cn_virtue_story', subject: 'chinese', name: '人物品质与文言启蒙', category: '古诗文积累', description: '理解《司马光》等文言小故事及人物品质。' },
    { code: 'cn_spring_creatures', subject: 'chinese', name: '春日诗句与生灵描写', category: '古诗文积累', description: '掌握《绝句》《惠崇春江晚景》及燕子荷花课文词语。' },
    { code: 'cn_fable_lesson', subject: 'chinese', name: '寓言故事与道理', category: '阅读理解', description: '理解寓言情节及其蕴含的生活道理。' },
    { code: 'cn_festival_culture', subject: 'chinese', name: '中华传统节日与古诗', category: '古诗文积累', description: '掌握春节、清明、重阳等传统节日诗句与习俗。' },
    { code: 'cn_experiment_words', subject: 'chinese', name: '观察实验与关联词', category: '字词基础', description: '掌握因果、转折等关联词与实验观察课文要点。' },
    { code: 'cn_imagination', subject: 'chinese', name: '大胆想象与词语运用', category: '阅读理解', description: '结合想象主题课文理解句子表达与修辞。' },
    { code: 'cn_childhood_words', subject: 'chinese', name: '多彩童年与多义字', category: '字词基础', description: '结合语境理解一字多义与童年主题课文。' },
    { code: 'cn_wonder_world', subject: 'chinese', name: '奇妙世界与成语积累', category: '字词基础', description: '掌握AABB/ABAC等成语及事物特点描写。' },
    { code: 'cn_folk_story', subject: 'chinese', name: '有趣故事与复述要点', category: '阅读理解', description: '理解故事转折、人物特点与常用成语。' },
    // 英语 PEP 新增考点
    { code: 'en_colours', subject: 'english', name: '颜色词汇与问候', category: '词汇基础', description: '掌握 red, blue, yellow, green 等颜色单词与日常问候。' },
    { code: 'en_body_parts', subject: 'english', name: '身体部位词汇', category: '词汇基础', description: '掌握 eye, ear, nose, mouth, hand 等身体部位单词。' },
    { code: 'en_animals', subject: 'english', name: '常见动物词汇', category: '词汇基础', description: '掌握 cat, dog, duck, panda, tiger 等动物单词。' },
    { code: 'en_food_drinks', subject: 'english', name: '食物饮品与表达', category: '词汇基础', description: '掌握 bread, milk, juice, egg 等食物词汇及点餐句型。' },
    { code: 'en_numbers_1_10', subject: 'english', name: '数字 1-10 与年龄问答', category: '词汇基础', description: '掌握 one 到 ten 拼写及 How old are you? 句型。' },
    { code: 'en_countries_intro', subject: 'english', name: '国家与自我介绍', category: '日常交际', description: '掌握 China, UK, USA, Canada 及 Where are you from?。' },
    { code: 'en_family', subject: 'english', name: '家庭成员词汇', category: '词汇基础', description: '掌握 father, mother, brother, sister, grandpa 等词。' },
    { code: 'en_zoo_adj', subject: 'english', name: '动物特征形容词', category: '词汇基础', description: '掌握 tall, short, fat, thin, big, small 等形容词。' },
    { code: 'en_prepositions', subject: 'english', name: '方位介词与日常物品', category: '日常交际', description: '掌握 in, on, under 及 Where is...? 句型。' },
    { code: 'en_fruits_likes', subject: 'english', name: '水果词汇与喜好问答', category: '日常交际', description: '掌握 apple, pear, banana, orange 及 Do you like...?。' },
    { code: 'en_numbers_11_20', subject: 'english', name: '数字 11-20 与数量问答', category: '词汇基础', description: '掌握 eleven 到 twenty 及 How many...? 句型。' },
];
exports.grade3NodeDefs = [
    // 数学上册（9 单元）
    { id: 'node_math_u1', subject: 'math', edition: '人教版', grade: 3, semester: 1, unitIndex: 1, title: '第一单元 时、分、秒', sortOrder: 1 },
    { id: 'node_math_u2', subject: 'math', edition: '人教版', grade: 3, semester: 1, unitIndex: 2, title: '第二单元 万以内的加法和减法（一）', sortOrder: 2 },
    { id: 'node_math_u3', subject: 'math', edition: '人教版', grade: 3, semester: 1, unitIndex: 3, title: '第三单元 测量（毫米、分米、千米、吨）', sortOrder: 3 },
    { id: 'node_math_u4', subject: 'math', edition: '人教版', grade: 3, semester: 1, unitIndex: 4, title: '第四单元 万以内的加法和减法（二）', sortOrder: 4 },
    { id: 'node_math_u5', subject: 'math', edition: '人教版', grade: 3, semester: 1, unitIndex: 5, title: '第五单元 倍的认识', sortOrder: 5 },
    { id: 'node_math_u6', subject: 'math', edition: '人教版', grade: 3, semester: 1, unitIndex: 6, title: '第六单元 多位数乘一位数', sortOrder: 6 },
    { id: 'node_math_u7', subject: 'math', edition: '人教版', grade: 3, semester: 1, unitIndex: 7, title: '第七单元 长方形和正方形（周长）', sortOrder: 7 },
    { id: 'node_math_u8', subject: 'math', edition: '人教版', grade: 3, semester: 1, unitIndex: 8, title: '第八单元 分数的初步认识', sortOrder: 8 },
    { id: 'node_math_u9', subject: 'math', edition: '人教版', grade: 3, semester: 1, unitIndex: 9, title: '第九单元 数学广角——集合', sortOrder: 9 },
    // 数学下册（8 单元）
    { id: 'node_math_s2_u1', subject: 'math', edition: '人教版', grade: 3, semester: 2, unitIndex: 1, title: '第一单元 位置与方向（一）', sortOrder: 1 },
    { id: 'node_math_s2_u2', subject: 'math', edition: '人教版', grade: 3, semester: 2, unitIndex: 2, title: '第二单元 除数是一位数的除法', sortOrder: 2 },
    { id: 'node_math_s2_u3', subject: 'math', edition: '人教版', grade: 3, semester: 2, unitIndex: 3, title: '第三单元 复式统计表', sortOrder: 3 },
    { id: 'node_math_s2_u4', subject: 'math', edition: '人教版', grade: 3, semester: 2, unitIndex: 4, title: '第四单元 两位数乘两位数', sortOrder: 4 },
    { id: 'node_math_s2_u5', subject: 'math', edition: '人教版', grade: 3, semester: 2, unitIndex: 5, title: '第五单元 面积', sortOrder: 5 },
    { id: 'node_math_s2_u6', subject: 'math', edition: '人教版', grade: 3, semester: 2, unitIndex: 6, title: '第六单元 年、月、日', sortOrder: 6 },
    { id: 'node_math_s2_u7', subject: 'math', edition: '人教版', grade: 3, semester: 2, unitIndex: 7, title: '第七单元 小数的初步认识', sortOrder: 7 },
    { id: 'node_math_s2_u8', subject: 'math', edition: '人教版', grade: 3, semester: 2, unitIndex: 8, title: '第八单元 数学广角——搭配（二）', sortOrder: 8 },
    // 语文上册（8 单元）
    { id: 'node_cn_u1', subject: 'chinese', edition: '人教版', grade: 3, semester: 1, unitIndex: 1, title: '第一单元 校园生活与易错字词', sortOrder: 1 },
    { id: 'node_cn_u2', subject: 'chinese', edition: '人教版', grade: 3, semester: 1, unitIndex: 2, title: '第二单元 金秋时节（秋天的词语与句子）', sortOrder: 2 },
    { id: 'node_cn_u3', subject: 'chinese', edition: '人教版', grade: 3, semester: 1, unitIndex: 3, title: '第三单元 童话世界', sortOrder: 3 },
    { id: 'node_cn_u4', subject: 'chinese', edition: '人教版', grade: 3, semester: 1, unitIndex: 4, title: '第四单元 预测与阅读策略', sortOrder: 4 },
    { id: 'node_cn_u5', subject: 'chinese', edition: '人教版', grade: 3, semester: 1, unitIndex: 5, title: '第五单元 留心观察', sortOrder: 5 },
    { id: 'node_cn_u6', subject: 'chinese', edition: '人教版', grade: 3, semester: 1, unitIndex: 6, title: '第六单元 祖国山河', sortOrder: 6 },
    { id: 'node_cn_u7', subject: 'chinese', edition: '人教版', grade: 3, semester: 1, unitIndex: 7, title: '第七单元 我与自然', sortOrder: 7 },
    { id: 'node_cn_u8', subject: 'chinese', edition: '人教版', grade: 3, semester: 1, unitIndex: 8, title: '第八单元 美好品质', sortOrder: 8 },
    // 语文下册（8 单元）
    { id: 'node_cn_s2_u1', subject: 'chinese', edition: '人教版', grade: 3, semester: 2, unitIndex: 1, title: '第一单元 可爱的生灵', sortOrder: 1 },
    { id: 'node_cn_s2_u2', subject: 'chinese', edition: '人教版', grade: 3, semester: 2, unitIndex: 2, title: '第二单元 寓言故事', sortOrder: 2 },
    { id: 'node_cn_s2_u3', subject: 'chinese', edition: '人教版', grade: 3, semester: 2, unitIndex: 3, title: '第三单元 中华传统节日', sortOrder: 3 },
    { id: 'node_cn_s2_u4', subject: 'chinese', edition: '人教版', grade: 3, semester: 2, unitIndex: 4, title: '第四单元 观察与发现', sortOrder: 4 },
    { id: 'node_cn_s2_u5', subject: 'chinese', edition: '人教版', grade: 3, semester: 2, unitIndex: 5, title: '第五单元 大胆想象', sortOrder: 5 },
    { id: 'node_cn_s2_u6', subject: 'chinese', edition: '人教版', grade: 3, semester: 2, unitIndex: 6, title: '第六单元 多彩童年', sortOrder: 6 },
    { id: 'node_cn_s2_u7', subject: 'chinese', edition: '人教版', grade: 3, semester: 2, unitIndex: 7, title: '第七单元 奇妙的世界', sortOrder: 7 },
    { id: 'node_cn_s2_u8', subject: 'chinese', edition: '人教版', grade: 3, semester: 2, unitIndex: 8, title: '第八单元 有趣的故事', sortOrder: 8 },
    // 英语 PEP 上册（6 单元）
    { id: 'node_en_u1', subject: 'english', edition: '人教版', grade: 3, semester: 1, unitIndex: 1, title: 'Unit 1 Hello!（打招呼与文具）', sortOrder: 1 },
    { id: 'node_en_u2', subject: 'english', edition: '人教版', grade: 3, semester: 1, unitIndex: 2, title: 'Unit 2 Colours（颜色与日常问候）', sortOrder: 2 },
    { id: 'node_en_u3', subject: 'english', edition: '人教版', grade: 3, semester: 1, unitIndex: 3, title: 'Unit 3 Look at me!（身体部位）', sortOrder: 3 },
    { id: 'node_en_u4', subject: 'english', edition: '人教版', grade: 3, semester: 1, unitIndex: 4, title: 'Unit 4 We love animals（常见动物）', sortOrder: 4 },
    { id: 'node_en_u5', subject: 'english', edition: '人教版', grade: 3, semester: 1, unitIndex: 5, title: "Unit 5 Let's eat!（食物与饮品）", sortOrder: 5 },
    { id: 'node_en_u6', subject: 'english', edition: '人教版', grade: 3, semester: 1, unitIndex: 6, title: 'Unit 6 Happy birthday!（数字 1-10）', sortOrder: 6 },
    // 英语 PEP 下册（6 单元）
    { id: 'node_en_s2_u1', subject: 'english', edition: '人教版', grade: 3, semester: 2, unitIndex: 1, title: 'Unit 1 Welcome back to school!', sortOrder: 1 },
    { id: 'node_en_s2_u2', subject: 'english', edition: '人教版', grade: 3, semester: 2, unitIndex: 2, title: 'Unit 2 My family（家庭成员）', sortOrder: 2 },
    { id: 'node_en_s2_u3', subject: 'english', edition: '人教版', grade: 3, semester: 2, unitIndex: 3, title: 'Unit 3 At the zoo（动物特征）', sortOrder: 3 },
    { id: 'node_en_s2_u4', subject: 'english', edition: '人教版', grade: 3, semester: 2, unitIndex: 4, title: 'Unit 4 Where is my car?（方位）', sortOrder: 4 },
    { id: 'node_en_s2_u5', subject: 'english', edition: '人教版', grade: 3, semester: 2, unitIndex: 5, title: 'Unit 5 Do you like pears?（水果）', sortOrder: 5 },
    { id: 'node_en_s2_u6', subject: 'english', edition: '人教版', grade: 3, semester: 2, unitIndex: 6, title: 'Unit 6 How many?（数字 11-20）', sortOrder: 6 },
];
function buildGrade3Questions(tags) {
    return [
        // ==================== 数学上册（新增 6 单元） ====================
        // U1 时、分、秒
        numQ('q_m1_u1_1', 'node_math_u1', tags.math_time_hms, 'fill', '2 分 =（  ）秒', '提示：1 分 = 60 秒', '120', '2 × 60 = 120（秒）。', null, ['120秒']),
        numQ('q_m1_u1_2', 'node_math_u1', tags.math_time_hms, 'fill', '1 时 20 分 =（  ）分', '提示：1 时 = 60 分', '80', '60 + 20 = 80（分）。', null, ['80分']),
        numQ('q_m1_u1_3', 'node_math_u1', tags.math_time_hms, 'fill', '小明 8:15 从家出发，8:40 到学校，路上用了多少分钟？', '只填写数字', '25', '40 - 15 = 25（分钟）。', null, ['25分', '25分钟']),
        // U3 测量
        numQ('q_m1_u3_1', 'node_math_u3', tags.math_measure_unit, 'fill', '3 千米 =（  ）米', '提示：1 千米 = 1000 米', '3000', '3 × 1000 = 3000（米）。', null, ['3000米']),
        numQ('q_m1_u3_2', 'node_math_u3', tags.math_measure_unit, 'fill', '5 厘米 =（  ）毫米', '提示：1 厘米 = 10 毫米', '50', '5 × 10 = 50（毫米）。', null, ['50毫米']),
        numQ('q_m1_u3_3', 'node_math_u3', tags.math_measure_unit, 'fill', '4 吨 =（  ）千克', '提示：1 吨 = 1000 千克', '4000', '4 × 1000 = 4000（千克）。', null, ['4000千克']),
        // U5 倍的认识
        numQ('q_m1_u5_1', 'node_math_u5', tags.math_times_relation, 'fill', '红花有 18 朵，黄花有 6 朵，红花是黄花的几倍？', '只填写数字', '3', '18 ÷ 6 = 3，红花是黄花的 3 倍。', 'math_word_compare', ['3倍']),
        numQ('q_m1_u5_2', 'node_math_u5', tags.math_times_relation, 'fill', '第一行画了 7 个圆，第二行的数量是第一行的 5 倍，第二行有多少个？', '只填写数字', '35', '7 × 5 = 35（个）。', 'math_word_compare', ['35个']),
        numQ('q_m1_u5_3', 'node_math_u5', tags.math_times_relation, 'fill', '小华今年 8 岁，妈妈的年龄是小华的 4 倍，妈妈今年多少岁？', '只填写数字', '32', '8 × 4 = 32（岁）。', 'math_word_compare', ['32岁']),
        // U7 长方形和正方形
        numQ('q_m1_u7_1', 'node_math_u7', tags.math_perimeter, 'fill', '一个长方形长 8 厘米，宽 5 厘米，它的周长是多少厘米？', '周长 = (长 + 宽) × 2', '26', '(8 + 5) × 2 = 26（厘米）。', null, ['26厘米']),
        numQ('q_m1_u7_2', 'node_math_u7', tags.math_perimeter, 'fill', '一个正方形花坛边长 9 米，绕它走一圈是多少米？', '周长 = 边长 × 4', '36', '9 × 4 = 36（米）。', null, ['36米']),
        numQ('q_m1_u7_3', 'node_math_u7', tags.math_perimeter, 'fill', '一根铁丝正好围成边长 6 分米的正方形，这根铁丝长多少分米？', '只填写数字', '24', '6 × 4 = 24（分米）。', null, ['24分米']),
        // U8 分数的初步认识
        choice('q_m1_u8_1', 'math', 'node_math_u8', tags.math_fraction_intro, '把一个蛋糕平均分成 8 份，吃了 3 份，吃了这个蛋糕的几分之几？', '选出正确分数', ['3/8', '8/3', '3/5'], 'A', '平均分成 8 份，分母是 8；吃了 3 份，分子是 3，即 3/8。'),
        choice('q_m1_u8_2', 'math', 'node_math_u8', tags.math_fraction_intro, '计算：2/7 + 3/7 = ?', '同分母分数相加，分母不变', ['5/14', '5/7', '6/7'], 'B', '同分母分数相加，分母 7 不变，分子 2 + 3 = 5，结果为 5/7。'),
        choice('q_m1_u8_3', 'math', 'node_math_u8', tags.math_fraction_intro, '1/3 和 1/5 相比，哪个分数更大？', '分子相同，分母越小分数越大', ['1/3 更大', '1/5 更大', '一样大'], 'A', '同样一个整体平均分的份数越少，每份越大，所以 1/3 > 1/5。'),
        // U9 数学广角——集合
        numQ('q_m1_u9_1', 'node_math_u9', tags.math_set_overlap, 'fill', '参加跳绳的有 9 人，参加跑步的有 6 人，两项都参加的有 3 人。一共有多少人？', '去掉重复计算的人数', '12', '9 + 6 - 3 = 12（人）。', null, ['12人']),
        numQ('q_m1_u9_2', 'node_math_u9', tags.math_set_overlap, 'fill', '三(1)班有 10 人喜欢画画，8 人喜欢唱歌，两样都喜欢的有 4 人。至少喜欢一样的有多少人？', '只填写数字', '14', '10 + 8 - 4 = 14（人）。', null, ['14人']),
        numQ('q_m1_u9_3', 'node_math_u9', tags.math_set_overlap, 'fill', '两根木条各长 20 厘米，重叠捆在一起，重叠部分长 5 厘米。总长度是多少厘米？', '只填写数字', '35', '20 + 20 - 5 = 35（厘米）。', null, ['35厘米']),
        // ==================== 数学下册（8 单元） ====================
        // S2 U1 位置与方向
        choice('q_m2_u1_1', 'math', 'node_math_s2_u1', tags.math_direction, '面向早晨升起的太阳时，你的背后是什么方向？', '想一想上北下南左西右东', ['南', '西', '北'], 'B', '太阳从东边升起，面向东时，背后是西，左面是北，右面是南。'),
        choice('q_m2_u1_2', 'math', 'node_math_s2_u1', tags.math_direction, '学校在小明家的东南方向，那么小明家在学校的（  ）方向。', '方向具有相对性', ['东北', '西南', '西北'], 'C', '东南的相对方向是西北。'),
        choice('q_m2_u1_3', 'math', 'node_math_s2_u1', tags.math_direction, '地图上通常是按什么口诀绘制方向的？', '选出正确描述', ['上北下南，左西右东', '上南下北，左东右西', '上北下南，左东右西'], 'A', '绘制地图的标准规则是“上北下南，左西右东”。'),
        // S2 U2 除数是一位数的除法
        numQ('q_m2_u2_1', 'node_math_s2_u2', tags.math_div_1digit, 'calc', '84 ÷ 4 = ?', '先算 80÷4，再算 4÷4', '21', '80 ÷ 4 = 20，4 ÷ 4 = 1，20 + 1 = 21。', 'math_div_1digit'),
        numQ('q_m2_u2_2', 'node_math_s2_u2', tags.math_div_1digit, 'calc', '96 ÷ 3 = ?', '除数是一位数的除法', '32', '90 ÷ 3 = 30，6 ÷ 3 = 2，结果为 32。', 'math_div_1digit'),
        numQ('q_m2_u2_3', 'node_math_s2_u2', tags.math_div_1digit, 'calc', '120 ÷ 6 = ?', '看成 12 个十除以 6', '20', '12 ÷ 6 = 2，所以 120 ÷ 6 = 20。', 'math_div_1digit'),
        numQ('q_m2_u2_4', 'node_math_s2_u2', tags.math_div_1digit, 'fill', '75 颗糖平均分给 5 个小朋友，每人分到多少颗？', '只填写数字', '15', '75 ÷ 5 = 15（颗）。', 'math_div_1digit', ['15颗']),
        // S2 U3 复式统计表
        numQ('q_m2_u3_1', 'node_math_s2_u3', tags.math_stat_table, 'fill', '某班男生喜欢篮球的有 12 人，女生有 8 人，喜欢篮球的一共有多少人？', '只填写数字', '20', '12 + 8 = 20（人）。', null, ['20人']),
        numQ('q_m2_u3_2', 'node_math_s2_u3', tags.math_stat_table, 'fill', '统计表中科技书借出 26 本，故事书借出 41 本，故事书比科技书多借出多少本？', '只填写数字', '15', '41 - 26 = 15（本）。', null, ['15本']),
        choice('q_m2_u3_3', 'math', 'node_math_s2_u3', tags.math_stat_table, '使用“复式统计表”最大的好处是什么？', '结合课堂理解选择', ['只能记录一个小组', '便于对比两组或多组数据', '不需要填写表头'], 'B', '复式统计表把多组同类数据放在一起，方便直观地横向或纵向比较。'),
        // S2 U4 两位数乘两位数
        numQ('q_m2_u4_1', 'node_math_s2_u4', tags.math_mul_2x2, 'calc', '12 × 14 = ?', '提示：12×10 + 12×4', '168', '12 × 10 = 120，12 × 4 = 48，120 + 48 = 168。', 'math_mul_2x2'),
        numQ('q_m2_u4_2', 'node_math_s2_u4', tags.math_mul_2x2, 'calc', '25 × 20 = ?', '先算 25×2 再添 0', '500', '25 × 2 = 50，末尾添一个 0 得到 500。', 'math_mul_2x2'),
        numQ('q_m2_u4_3', 'node_math_s2_u4', tags.math_mul_2x2, 'calc', '15 × 16 = ?', '拆分成 15×10 + 15×6', '240', '15 × 10 = 150，15 × 6 = 90，相加为 240。', 'math_mul_2x2'),
        numQ('q_m2_u4_4', 'node_math_s2_u4', tags.math_mul_2x2, 'fill', '每箱牛奶 24 盒，学校买了 12 箱，一共有多少盒？', '只填写数字', '288', '24 × 12 = 288（盒）。', 'math_mul_2x2', ['288盒']),
        // S2 U5 面积
        numQ('q_m2_u5_1', 'node_math_s2_u5', tags.math_area, 'fill', '一个长方形长 9 米，宽 4 米，面积是多少平方米？', '面积 = 长 × 宽', '36', '9 × 4 = 36（平方米）。', null, ['36平方米']),
        numQ('q_m2_u5_2', 'node_math_s2_u5', tags.math_area, 'fill', '一个正方形边长 7 分米，面积是多少平方分米？', '面积 = 边长 × 边长', '49', '7 × 7 = 49（平方分米）。', null, ['49平方分米']),
        numQ('q_m2_u5_3', 'node_math_s2_u5', tags.math_area, 'fill', '5 平方米 =（  ）平方分米', '提示：1 平方米 = 100 平方分米', '500', '相邻面积单位进率是 100，5 × 100 = 500。', null, ['500平方分米']),
        // S2 U6 年、月、日
        choice('q_m2_u6_1', 'math', 'node_math_s2_u6', tags.math_calendar, '以下哪一年是闰年？', '公历年份是 4 的倍数（整百年须为 400 的倍数）', ['2023年', '2024年', '2025年'], 'B', '2024 ÷ 4 = 506，没有余数，所以 2024 年是闰年，2 月有 29 天。'),
        choice('q_m2_u6_2', 'math', 'node_math_s2_u6', tags.math_calendar, '下午 3 时用 24 时计时法表示是？', '下午时间加上 12 时', ['3:00', '13:00', '15:00'], 'C', '3 + 12 = 15，所以下午 3 时是 15:00。'),
        numQ('q_m2_u6_3', 'node_math_s2_u6', tags.math_calendar, 'fill', '一年中有几个大月（31 天）？', '一三五七八十腊', '7', '1、3、5、7、8、10、12 月都是 31 天，共 7 个大月。', null, ['7个']),
        // S2 U7 小数的初步认识
        choice('q_m2_u7_1', 'math', 'node_math_s2_u7', tags.math_decimal_intro, '计算：0.8 + 0.5 = ?', '小数点对齐再相加', ['1.3', '0.13', '1.2'], 'A', '8 个 0.1 加 5 个 0.1 是 13 个 0.1，即 1.3。'),
        choice('q_m2_u7_2', 'math', 'node_math_s2_u7', tags.math_decimal_intro, '计算：3.4 - 1.7 = ?', '注意借位', ['2.3', '1.7', '1.3'], 'B', '3.4 - 1.7 = 1.7。'),
        choice('q_m2_u7_3', 'math', 'node_math_s2_u7', tags.math_decimal_intro, '比较大小：2.6 和 2.9 谁更大？', '先比整数部分，再比十分位', ['2.6 更大', '一样大', '2.9 更大'], 'C', '整数部分都是 2，十分位上 9 > 6，所以 2.9 > 2.6。'),
        // S2 U8 数学广角——搭配（二）
        numQ('q_m2_u8_1', 'node_math_s2_u8', tags.math_pairing, 'fill', '有 2 件上衣和 3 条裤子，每次穿一件上衣配一条裤子，有多少种不同穿法？', '乘法原理', '6', '2 × 3 = 6（种）。', null, ['6种']),
        numQ('q_m2_u8_2', 'node_math_s2_u8', tags.math_pairing, 'fill', '4 个好朋友每两人握一次手，一共要握多少次手？', '有序数一数：3+2+1', '6', '3 + 2 + 1 = 6（次）。', null, ['6次']),
        numQ('q_m2_u8_3', 'node_math_s2_u8', tags.math_pairing, 'fill', '用数字 1、2、3 组成没有重复数字的两位数，一共可以组成多少个？', '十位有 3 种选法', '6', '12、13、21、23、31、32，共 6 个。', null, ['6个']),
        // ==================== 语文上册（新增 6 单元） ====================
        // U3 童话世界
        choice('q_cn1_u3_1', 'chinese', 'node_cn_u3', tags.cn_reading_fairy, '《卖火柴的小女孩》的作者是丹麦童话作家？', '文学常识', ['安徒生', '格林兄弟', '叶圣陶'], 'A', '《卖火柴的小女孩》是安徒生的经典童话作品。'),
        choice('q_cn1_u3_2', 'chinese', 'node_cn_u3', tags.cn_reading_fairy, '下列词语中带有“口”字旁，且多与“吃”有关的是？', '识字规律', ['喊、叫、嚷', '咬、嚼、吞', '吵、唤、呜'], 'B', '“咬、嚼、吞”都表示与“吃”有关的动作。'),
        choice('q_cn1_u3_3', 'chinese', 'node_cn_u3', tags.cn_reading_fairy, '在《在牛肚子里旅行》中，帮助青头的朋友红头脱险的办法是？', '课文理解', ['大声哭喊', '让红头躲在牛鼻子里引发打喷嚏', '用力推开牛嘴'], 'B', '青头提醒红头，牛反刍时会打喷嚏，从而顺利逃出。'),
        // U4 预测与阅读策略
        choice('q_cn1_u4_1', 'chinese', 'node_cn_u4', tags.cn_reading_predict, '在阅读故事时，我们“预测”故事结局的依据不包括？', '阅读策略', ['题目和插图', '文章内容和生活经验', '随便乱猜不看原文'], 'C', '预测需要依据题目、插图、上下文线索和生活经验。'),
        choice('q_cn1_u4_2', 'chinese', 'node_cn_u4', tags.cn_reading_predict, '“百发百_____”应填入哪个字组成四字成语？', '数字成语', ['中', '胜', '灵'], 'A', '成语是“百发百中”。'),
        choice('q_cn1_u4_3', 'chinese', 'node_cn_u4', tags.cn_reading_predict, '“人心齐，泰山移”告诉我们的道理是？', '日积月累', ['一个人的力量最大', '团结起来力量大', '爬山要注意安全'], 'B', '这句话强调团结协作的重要性。'),
        // U5 留心观察
        choice('q_cn1_u5_1', 'chinese', 'node_cn_u5', tags.cn_observe_nature, '《搭船的鸟》中，那只翠绿又带点蓝色羽毛的鸟是？', '课文理解', ['翠鸟', '啄木鸟', '喜鹊'], 'A', '课文描写了羽毛色彩鲜艳、捕鱼敏捷的翠鸟。'),
        choice('q_cn1_u5_2', 'chinese', 'node_cn_u5', tags.cn_observe_nature, '《金色的草地》中，蒲公英在中午时是什么颜色？', '留心观察', ['绿色', '金色', '白色'], 'B', '中午花瓣张开，草地是金色的；早晚花瓣合拢，草地是绿色的。'),
        choice('q_cn1_u5_3', 'chinese', 'node_cn_u5', tags.cn_observe_nature, '“我穿着蓑衣，在船头_____着雨水。”最恰当的动词是？', '动词辨析', ['吹', '听', '打'], 'B', '句中表现安静坐船感受雨景，用“听”最贴切。'),
        // U6 祖国山河
        choice('q_cn1_u6_1', 'chinese', 'node_cn_u6', tags.cn_scenery_poem, '“两岸青山相对出，孤帆一片日边来。”的作者是？', '《望天门山》', ['李白', '杜甫', '苏轼'], 'A', '这两句出自唐代诗人李白的《望天门山》。'),
        choice('q_cn1_u6_2', 'chinese', 'node_cn_u6', tags.cn_scenery_poem, '“欲把西湖比西子，_____。”下一句是？', '《饮湖上初晴后雨》', ['淡妆浓抹总相宜', '江枫渔火对愁眠', '遥望洞庭山水翠'], 'A', '苏轼把西湖比作美人西施：淡妆浓抹总相宜。'),
        choice('q_cn1_u6_3', 'chinese', 'node_cn_u6', tags.cn_scenery_poem, '《富饶的西沙群岛》一文中，西沙群岛位于我国的？', '地理与课文', ['黄海', '南海', '渤海'], 'B', '西沙群岛位于我国南海的西北部。'),
        // U7 我与自然
        choice('q_cn1_u7_1', 'chinese', 'node_cn_u7', tags.cn_nature_sound, '《大自然的声音》把风比作？', '课文理解', ['大自然的歌手', '大自然的音乐家', '大自然的画家'], 'B', '课文说“风，是大自然的音乐家”，它会在森林里演奏手风琴。'),
        choice('q_cn1_u7_2', 'chinese', 'node_cn_u7', tags.cn_nature_sound, '下列词语都是描写声音的拟声词是？', '词语积累', ['哗哗、淙淙、唧哩哩', '红彤彤、金灿灿', '静悄悄、慢腾腾'], 'A', '哗哗、淙淙、唧哩哩都是模拟声音的词语。'),
        choice('q_cn1_u7_3', 'chinese', 'node_cn_u7', tags.cn_nature_sound, '“小溪_____地流向大海。”括号里最适合填？', '词语搭配', ['滴滴答答', '淙淙', '叽叽喳喳'], 'B', '“淙淙”常用来形容小溪流动的声音。'),
        // U8 美好品质
        choice('q_cn1_u8_1', 'chinese', 'node_cn_u8', tags.cn_virtue_story, '文言文《司马光》中“光持石击瓮破之”的“之”指的是？', '字词理解', ['小朋友', '水瓮', '石头'], 'B', '司马光拿着石头打破了水瓮，“之”指代“瓮”。'),
        choice('q_cn1_u8_2', 'chinese', 'node_cn_u8', tags.cn_virtue_story, '《掌声》中同学们两次给英子鼓掌，英子发生了什么变化？', '课文理解', ['变得更自卑', '从自卑变得开朗自信', '不愿意再上学'], 'B', '鼓励的掌声让英子重拾信心，变得开朗起来。'),
        choice('q_cn1_u8_3', 'chinese', 'node_cn_u8', tags.cn_virtue_story, '“爱人若爱其身”出自哪部经典？', '日积月累', ['《墨子》', '《论语》', '《孟子》'], 'A', '“爱人若爱其身”出自《墨子》，意思是爱别人就像爱自己一样。'),
        // ==================== 语文下册（8 单元） ====================
        // S2 U1 可爱的生灵
        choice('q_cn2_u1_1', 'chinese', 'node_cn_s2_u1', tags.cn_spring_creatures, '“迟日江山丽，春风花草香。”描写的季节是？', '杜甫《绝句》', ['春天', '夏天', '秋天'], 'A', '“迟日”“春风”点明了明媚的春天。'),
        choice('q_cn2_u1_2', 'chinese', 'node_cn_s2_u1', tags.cn_spring_creatures, '“竹外桃花三两枝，_____。”下一句是？', '苏轼《惠崇春江晚景》', ['春江水暖鸭先知', '春眠不觉晓', '满园春色关不住'], 'A', '下句是“春江水暖鸭先知”。'),
        choice('q_cn2_u1_3', 'chinese', 'node_cn_s2_u1', tags.cn_spring_creatures, '《荷花》一文中，“挨挨挤挤”形容荷叶的特点是？', '词语理解', ['又多又密', '非常稀疏', '已经枯萎'], 'A', '“挨挨挤挤”生动写出了荷叶繁茂、茂密的样子。'),
        // S2 U2 寓言故事
        choice('q_cn2_u2_1', 'chinese', 'node_cn_s2_u2', tags.cn_fable_lesson, '《守株待兔》告诉我们的道理是？', '寓言寓意', ['不要存在侥幸心理，要靠自己努力', '每天都要在树下等兔子', '兔子跑得很快'], 'A', '不劳动只指望意外收获是不现实的。'),
        choice('q_cn2_u2_2', 'chinese', 'node_cn_s2_u2', tags.cn_fable_lesson, '《陶罐和铁罐》中，很多年后被挖出来依然光洁如新的是？', '课文理解', ['铁罐', '陶罐', '两个都消失了'], 'B', '铁罐氧化生锈了，陶罐却保存完好。'),
        choice('q_cn2_u2_3', 'chinese', 'node_cn_s2_u2', tags.cn_fable_lesson, '“井底之蛙”比喻什么样的人？', '成语理解', ['见识短浅的人', '善于游泳的人', '非常勤劳的人'], 'A', '“井底之蛙”用来比喻目光短浅、见识有限的人。'),
        // S2 U3 中华传统节日
        choice('q_cn2_u3_1', 'chinese', 'node_cn_s2_u3', tags.cn_festival_culture, '“爆竹声中一岁除，春风送暖入屠苏。”写的是哪个传统节日？', '王安石《元日》', ['中秋节', '春节（元日）', '端午节'], 'B', '《元日》描写了农历正月初一春节的热闹景象。'),
        choice('q_cn2_u3_2', 'chinese', 'node_cn_s2_u3', tags.cn_festival_culture, '“独在异乡为异客，每逢佳节倍思亲。”中的“佳节”指？', '王维《九月九日忆山东兄弟》', ['重阳节', '元宵节', '清明节'], 'A', '农历九月九日是重阳节。'),
        choice('q_cn2_u3_3', 'chinese', 'node_cn_s2_u3', tags.cn_festival_culture, '《纸的发明》一课中，改进造纸术的是东汉的？', '文化常识', ['张衡', '蔡伦', '祖冲之'], 'B', '东汉时期蔡伦改进了造纸术，使纸张便于普及。'),
        // S2 U4 观察与发现
        choice('q_cn2_u4_1', 'chinese', 'node_cn_s2_u4', tags.cn_experiment_words, '《花钟》一文中，不同植物开花时间不同主要与什么有关？', '课文理解', ['温度、湿度、光照和昆虫活动时间', '花的颜色', '花盆大小'], 'A', '温度、湿度、光照等自然条件会影响开花时间。'),
        choice('q_cn2_u4_2', 'chinese', 'node_cn_s2_u4', tags.cn_experiment_words, '《蜜蜂》的作者法国昆虫学家法布尔做实验是为了验证？', '课文理解', ['蜜蜂能不能采蜜', '蜜蜂有没有辨认方向的能力', '蜜蜂飞得多高'], 'B', '法布尔通过标记放飞实验证实了蜜蜂能准确辨认方向。'),
        choice('q_cn2_u4_3', 'chinese', 'node_cn_s2_u4', tags.cn_experiment_words, '“_____蜜蜂被放飞在很远的地方，_____它仍能飞回家。”合适填入？', '关联词', ['因为……所以……', '虽然……但是……', '如果……就……'], 'B', '前后句是转折关系，应填“虽然……但是……”。'),
        // S2 U5 大胆想象
        choice('q_cn2_u5_1', 'chinese', 'node_cn_s2_u5', tags.cn_imagination, '《宇宙的另一边》中，作者想象宇宙的另一边有很多？', '课文理解', ['和这边相反却有趣的秘密', '一模一样的教室', '会说话的电视'], 'A', '作者充满童趣地想象着另一边与现实“相反”的奇妙世界。'),
        choice('q_cn2_u5_2', 'chinese', 'node_cn_s2_u5', tags.cn_imagination, '《我变成了一棵树》中，树上长出了各种形状的？', '课文理解', ['苹果', '鸟窝', '白云'], 'B', '英英变成树后，希望长出各种形状的鸟窝给小动物住。'),
        choice('q_cn2_u5_3', 'chinese', 'node_cn_s2_u5', tags.cn_imagination, '“气喘吁吁”属于哪一类结构的词语？', '词语结构', ['AABB', 'ABCC', 'ABAC'], 'B', '“气喘吁吁”是 ABCC 式词语（后两字相同）。'),
        // S2 U6 多彩童年
        choice('q_cn2_u6_1', 'chinese', 'node_cn_s2_u6', tags.cn_childhood_words, '“垂柳把溪水当作梳妆的镜子。”这句话使用的修辞手法是？', '修辞辨析', ['比喻、拟人', '夸张', '排比'], 'A', '把溪水比作镜子，又赋予垂柳“梳妆”的动作，兼有比喻和拟人。'),
        choice('q_cn2_u6_2', 'chinese', 'node_cn_s2_u6', tags.cn_childhood_words, '“味道”在“这颗苹果味道很甜”中的意思是？', '一词多义', ['舌头尝到的感觉', '趣味、情趣', '气味'], 'A', '这里指吃起来感受到的酸甜滋味。'),
        choice('q_cn2_u6_3', 'chinese', 'node_cn_s2_u6', tags.cn_childhood_words, '“人谁无过？过而能改，善莫大焉。”告诉我们？', '日积月累', ['人永远不能犯错', '有了错误能够改正就是最大的好事', '犯错不需要告诉别人'], 'B', '这句话鼓励大家知错能改。'),
        // S2 U7 奇妙的世界
        choice('q_cn2_u7_1', 'chinese', 'node_cn_s2_u7', tags.cn_wonder_world, '“无忧无虑”这个成语的结构是？', '成语积累', ['AABB', 'ABAC', 'AABC'], 'B', '“无X无X”属于 ABAC 式结构。'),
        choice('q_cn2_u7_2', 'chinese', 'node_cn_s2_u7', tags.cn_wonder_world, '《海底世界》描写海底是一个怎样的世界？', '课文理解', ['单调寂静的世界', '景色奇异、物产丰富的世界', '一片漆黑没有生命的世界'], 'B', '海底既有奇妙的声音与光亮，也有丰富的动物、植物和矿产。'),
        choice('q_cn2_u7_3', 'chinese', 'node_cn_s2_u7', tags.cn_wonder_world, '“兵来将挡，_____。”常用来表示遇到问题想办法应对。', '八字成语', ['水来土掩', '不入虎穴', '眼见为实'], 'A', '正确搭配是“兵来将挡，水来土掩”。'),
        // S2 U8 有趣的故事
        choice('q_cn2_u8_1', 'chinese', 'node_cn_s2_u8', tags.cn_folk_story, '《慢性子裁缝和急性子顾客》中，顾客最后想把衣服改成什么？', '课文理解', ['夹袄', '棉袄', '又回到棉袄'], 'C', '顾客反复改来改去，最终又回到了最初想做的棉袄。'),
        choice('q_cn2_u8_2', 'chinese', 'node_cn_s2_u8', tags.cn_folk_story, '《漏》这个有趣故事里，老虎和贼都把什么误以为是可怕的“漏”？', '课文理解', ['对方', '老奶奶', '大胖驴'], 'A', '老虎和贼在黑夜里互相误会，把对方当成了“漏”。'),
        choice('q_cn2_u8_3', 'chinese', 'node_cn_s2_u8', tags.cn_folk_story, '“善罢甘休”中“善”的意思接近于？', '词语理解', ['善良', '轻易、好好地', '擅长'], 'B', '“善罢甘休”指轻易地了结或罢休。'),
        // ==================== 英语 PEP 上册（新增 5 单元） ====================
        // U2 Colours
        choice('q_en1_u2_1', 'english', 'node_en_u2', tags.en_colours, '单词 “yellow” 的中文意思是？', '颜色词汇', ['绿色', '黄色', '蓝色'], 'B', 'yellow 表示“黄色”。'),
        choice('q_en1_u2_2', 'english', 'node_en_u2', tags.en_colours, '早上遇到老师，你应该说？', '日常问候', ['Good morning!', 'Good night!', 'Nice to meet you.'], 'A', '早上问候用 “Good morning!”。'),
        choice('q_en1_u2_3', 'english', 'node_en_u2', tags.en_colours, '“Colour it brown.” 的意思是？', '祈使句', ['把它涂成黑色。', '把它涂成棕色。', '把它涂成橙色。'], 'B', 'brown 是“棕色”。'),
        // U3 Look at me!
        choice('q_en1_u3_1', 'english', 'node_en_u3', tags.en_body_parts, '“Touch your nose.” 让你摸哪里？', '身体部位', ['眼睛', '耳朵', '鼻子'], 'C', 'nose 是“鼻子”，eye 是眼睛，ear 是耳朵。'),
        choice('q_en1_u3_2', 'english', 'node_en_u3', tags.en_body_parts, '别人问 “How are you?”，最常见的回答是？', '日常交际', ['I\'m fine, thank you.', 'I\'m ten.', 'Me too.'], 'A', '回答 “How are you?” 常用 “I\'m fine, thank you.”。'),
        choice('q_en1_u3_3', 'english', 'node_en_u3', tags.en_body_parts, '单词 “mouth” 的意思是？', '身体部位', ['嘴巴', '手', '脚'], 'A', 'mouth 是“嘴巴”。'),
        // U4 We love animals
        choice('q_en1_u4_1', 'english', 'node_en_u4', tags.en_animals, '“What\'s this?” “It\'s a panda.” 中的 panda 是？', '动物词汇', ['老虎', '大熊猫', '猴子'], 'B', 'panda 是“大熊猫”。'),
        choice('q_en1_u4_2', 'english', 'node_en_u4', tags.en_animals, '哪个单词是“鸭子”？', '动物词汇', ['duck', 'dog', 'bear'], 'A', 'duck 是鸭子，dog 是狗，bear 是熊。'),
        choice('q_en1_u4_3', 'english', 'node_en_u4', tags.en_animals, '“Act like an elephant.” 中的 elephant 是？', '动物词汇', ['鸟', '猫', '大象'], 'C', 'elephant 是“大象”。'),
        // U5 Let's eat!
        choice('q_en1_u5_1', 'english', 'node_en_u5', tags.en_food_drinks, '想要喝些牛奶，你可以说？', '点餐表达', ['I\'d like some milk.', 'I\'d like some bread.', 'I\'d like some eggs.'], 'A', 'milk 是牛奶，bread 是面包，egg 是鸡蛋。'),
        choice('q_en1_u5_2', 'english', 'node_en_u5', tags.en_food_drinks, '别人给你递水说 “Here you are.”，你应回答？', '礼貌用语', ['Thank you!', 'Goodbye!', 'Sure!'], 'A', '别人给你东西时应礼貌说 “Thank you!”。'),
        choice('q_en1_u5_3', 'english', 'node_en_u5', tags.en_food_drinks, '单词 “juice” 的意思是？', '饮品词汇', ['米饭', '鱼', '果汁'], 'C', 'juice 表示“果汁”。'),
        // U6 Happy birthday!
        choice('q_en1_u6_1', 'english', 'node_en_u6', tags.en_numbers_1_10, '英文 “eight” 对应的数字是？', '数字 1-10', ['7', '8', '9'], 'B', 'seven=7, eight=8, nine=9。'),
        choice('q_en1_u6_2', 'english', 'node_en_u6', tags.en_numbers_1_10, '别人问 “How old are you?” 是在问你？', '句型理解', ['你叫什么名字？', '你几岁了？', '你好吗？'], 'B', '“How old are you?” 用于询问年龄。'),
        choice('q_en1_u6_3', 'english', 'node_en_u6', tags.en_numbers_1_10, '“How many plates?” 的回答可以是？', '数量回答', ['Five.', 'Red.', 'Great!'], 'A', '“How many...?” 问数量，用数字 Five. 回答。'),
        // ==================== 英语 PEP 下册（6 单元） ====================
        // S2 U1 Welcome back to school!
        choice('q_en2_u1_1', 'english', 'node_en_s2_u1', tags.en_countries_intro, '“Where are you from?” 应该怎么回答？', '国家与来源', ['I\'m from China.', 'I\'m nine years old.', 'I like apples.'], 'A', '询问来自哪里用 “I\'m from + 国家/地点.” 回答。'),
        choice('q_en2_u1_2', 'english', 'node_en_s2_u1', tags.en_countries_intro, '缩写 “UK” 指的是哪个国家？', '国家词汇', ['美国', '英国', '加拿大'], 'B', 'UK 是英国，USA 是美国，Canada 是加拿大。'),
        choice('q_en2_u1_3', 'english', 'node_en_s2_u1', tags.en_countries_intro, '“She is a student.” 中的 student 是？', '词汇基础', ['老师', '学生', '医生'], 'B', 'student 是“学生”，teacher 是“老师”。'),
        // S2 U2 My family
        choice('q_en2_u2_1', 'english', 'node_en_s2_u2', tags.en_family, '“Who\'s that woman?” 是在问？', '家庭成员', ['那个男人是谁？', '那个女人是谁？', '那个女孩是谁？'], 'B', 'woman 是“女人”，man 是“男人”。'),
        choice('q_en2_u2_2', 'english', 'node_en_s2_u2', tags.en_family, '单词 “brother” 的中文意思是？', '家庭成员', ['兄弟', '姐妹', '爸爸'], 'A', 'brother 是哥哥或弟弟（兄弟）。'),
        choice('q_en2_u2_3', 'english', 'node_en_s2_u2', tags.en_family, '介绍你的妈妈时可以说？', '日常表达', ['This is my father.', 'This is my mother.', 'This is my grandpa.'], 'B', 'mother 是“妈妈”。'),
        // S2 U3 At the zoo
        choice('q_en2_u3_1', 'english', 'node_en_s2_u3', tags.en_zoo_adj, '“Look at that giraffe. It\'s so _____!” 长颈鹿很？', '形容词', ['tall', 'short', 'small'], 'A', '长颈鹿非常高，用 tall（高的）。'),
        choice('q_en2_u3_2', 'english', 'node_en_s2_u3', tags.en_zoo_adj, '单词 “thin” 的反义词是？', '反义词', ['big', 'fat', 'long'], 'B', 'thin（瘦的）的反义词是 fat（胖的）。'),
        choice('q_en2_u3_3', 'english', 'node_en_s2_u3', tags.en_zoo_adj, '“It has a long nose.” 最可能是哪种动物？', '动物特征', ['大象', '兔子', '小鸟'], 'A', '长鼻子（a long nose）是大象的典型特征。'),
        // S2 U4 Where is my car?
        choice('q_en2_u4_1', 'english', 'node_en_s2_u4', tags.en_prepositions, '“It\'s under the desk.” 表示东西在书桌？', '方位介词', ['里面', '上面', '下面'], 'C', 'in 在里面，on 在上面，under 在下面。'),
        choice('q_en2_u4_2', 'english', 'node_en_s2_u4', tags.en_prepositions, '“Where is my cap?” “It\'s _____ the box.” 在盒子里选？', '方位介词', ['in', 'under', 'tall'], 'A', '“在……里面”用介词 in。'),
        choice('q_en2_u4_3', 'english', 'node_en_s2_u4', tags.en_prepositions, '单词 “chair” 的中文意思是？', '日常物品', ['帽子', '椅子', '地图'], 'B', 'chair 是椅子，cap 是帽子，map 是地图。'),
        // S2 U5 Do you like pears?
        choice('q_en2_u5_1', 'english', 'node_en_s2_u5', tags.en_fruits_likes, '别人问 “Do you like apples?”，表示喜欢应回答？', '一般疑问句', ['Yes, I do.', 'No, I don\'t.', 'Thank you.'], 'A', '肯定回答用 “Yes, I do.”。'),
        choice('q_en2_u5_2', 'english', 'node_en_s2_u5', tags.en_fruits_likes, '哪个单词是“西瓜”？', '水果词汇', ['strawberry', 'watermelon', 'grape'], 'B', 'watermelon 是西瓜，grape 是葡萄，strawberry 是草莓。'),
        choice('q_en2_u5_3', 'english', 'node_en_s2_u5', tags.en_fruits_likes, '“I don\'t like bananas.” 的意思是？', '否定句', ['我喜欢香蕉。', '我不喜欢香蕉。', '我买了一些香蕉。'], 'B', 'don\'t like 表示“不喜欢”。'),
        // S2 U6 How many?
        choice('q_en2_u6_1', 'english', 'node_en_s2_u6', tags.en_numbers_11_20, '英文 “fifteen” 对应的数字是？', '数字 11-20', ['13', '14', '15'], 'C', 'thirteen=13, fourteen=14, fifteen=15。'),
        choice('q_en2_u6_2', 'english', 'node_en_s2_u6', tags.en_numbers_11_20, '“How many kites do you see?” “I see _____.”（20只）', '数字 11-20', ['twelve', 'twenty', 'eleven'], 'B', 'twelve=12, eleven=11, twenty=20。'),
        choice('q_en2_u6_3', 'english', 'node_en_s2_u6', tags.en_numbers_11_20, '10 + 9 = 19，19 的英文是？', '数字 11-20', ['nineteen', 'ninety', 'nine'], 'A', 'nineteen 是 19，ninety 是 90。'),
    ];
}
