"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.safeJsonParse = safeJsonParse;
exports.normalizeAnswerText = normalizeAnswerText;
exports.checkQuestionAnswer = checkQuestionAnswer;
exports.serializeQuestion = serializeQuestion;
function safeJsonParse(raw, fallback) {
    if (!raw)
        return fallback;
    try {
        return JSON.parse(raw);
    }
    catch {
        return fallback;
    }
}
function normalizeAnswerText(input) {
    const s = input
        .trim()
        .replace(/\s+/g, '')
        .replace(/（/g, '(')
        .replace(/）/g, ')')
        .replace(/＋/g, '+')
        .replace(/[－—–−]/g, '-')
        .replace(/[*＊]/g, '×')
        .replace(/÷/g, '÷')
        .replace(/＝/g, '=')
        .replace(/＞/g, '>')
        .replace(/＜/g, '<')
        .replace(/／/g, '/')
        .replace(/√|✓|对/g, '√')
        .replace(/错|✗|✘/g, '×')
        .toLowerCase();
    return s;
}
function checkQuestionAnswer(answerJson, userAnswerRaw) {
    const answer = safeJsonParse(answerJson, { value: '' });
    const expected = String(answer.value ?? '');
    const normalizedUser = normalizeAnswerText(String(userAnswerRaw ?? ''));
    if (!normalizedUser) {
        return { isCorrect: false, expected };
    }
    const candidates = [expected, ...(answer.aliases ?? [])].map(normalizeAnswerText);
    return {
        isCorrect: candidates.includes(normalizedUser),
        expected,
    };
}
function serializeQuestion(q, includeAnswer = false) {
    const parsedAnswer = safeJsonParse(q.answerJson, { value: '' });
    const base = {
        id: q.id,
        subject: q.subject,
        textbookNodeId: q.textbookNodeId,
        knowledgeTagId: q.knowledgeTagId,
        knowledgeTag: q.knowledgeTag ?? null,
        questionType: q.questionType,
        difficulty: q.difficulty,
        expectedDurationSec: q.expectedDurationSec,
        stem: safeJsonParse(q.stemJson, { text: '' }),
        options: q.optionsJson ? safeJsonParse(q.optionsJson, []) : null,
        inputMode: parsedAnswer.inputMode ?? null,
        templateCode: q.templateCode,
        visibility: q.visibility,
    };
    if (!includeAnswer) {
        return base;
    }
    return {
        ...base,
        answer: parsedAnswer,
        referenceImageUrl: parsedAnswer.referenceImageUrl ?? null,
        analysis: q.analysis,
    };
}
