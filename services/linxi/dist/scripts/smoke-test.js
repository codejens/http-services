"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const assert_1 = __importDefault(require("assert"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const http_1 = __importDefault(require("http"));
const index_1 = require("../src/index");
const prisma_1 = require("../src/lib/prisma");
async function main() {
    const app = (0, index_1.createApp)();
    const server = http_1.default.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;
    let uploadedFilePath = null;
    let createdDictationId = null;
    let createdClassId = null;
    let createdAssignmentId = null;
    const createdPrivateQuestionIds = [];
    const createdSessionIds = [];
    let createdMiniappUserId = null;
    const jsonReq = async (urlPath, opts = {}) => {
        const res = await fetch(`${baseUrl}${urlPath}`, {
            method: opts.method ?? 'GET',
            headers: {
                'Content-Type': 'application/json',
                ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
            },
            body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        });
        const data = await res.json();
        return { status: res.status, data };
    };
    try {
        // 1. 健康检查
        const health = await jsonReq('/api/health');
        assert_1.default.strictEqual(health.status, 200);
        assert_1.default.strictEqual(health.data.status, 'ok');
        console.log('✓ Health check passed');
        // 2. 学生演示登录 & 确保起始为免费态
        const studentLogin = await jsonReq('/api/auth/demo-login', {
            method: 'POST',
            body: { role: 'student', platform: 'weixin' },
        });
        assert_1.default.strictEqual(studentLogin.status, 200);
        const studentToken = studentLogin.data.token;
        if (studentLogin.data.user.isPro) {
            await jsonReq('/api/auth/toggle-pro-trial', { method: 'POST', token: studentToken });
        }
        console.log('✓ Student demo login passed (free tier confirmed)');
        // 3. 获取教材树（校验人教版三年级上下册 45 个单元完整覆盖）
        const tree = await jsonReq('/api/textbooks/tree?subject=math&grade=3&semester=1');
        assert_1.default.strictEqual(tree.status, 200);
        assert_1.default.strictEqual(tree.data.items.length, 9, 'Math 3A should have 9 units');
        const u2 = tree.data.items.find((n) => n.id === 'node_math_u2');
        assert_1.default.ok(u2 && u2.questionCount >= 4, 'Unit 2 should have questions');
        for (const [subj, sem, expected] of [
            ['math', 2, 8],
            ['chinese', 1, 8],
            ['chinese', 2, 8],
            ['english', 1, 6],
            ['english', 2, 6],
        ]) {
            const t = await jsonReq(`/api/textbooks/tree?subject=${subj}&grade=3&semester=${sem}`);
            assert_1.default.strictEqual(t.status, 200);
            assert_1.default.strictEqual(t.data.items.length, expected, `${subj} S${sem} should have ${expected} units`);
            for (const node of t.data.items) {
                assert_1.default.ok(node.questionCount >= 3, `${node.id} should have at least 3 questions`);
            }
        }
        console.log('✓ Textbook tree passed (45 PEP Grade 3 units across S1/S2)');
        // 3.1 自由刷题随机抽题校验（无重复 ID 且数量符合 limit）
        const freeStart = await jsonReq('/api/practice/start', {
            method: 'POST',
            token: studentToken,
            body: { mode: 'free', subject: 'math', limit: 6 },
        });
        assert_1.default.strictEqual(freeStart.status, 200);
        assert_1.default.ok(freeStart.data.questions.length >= 1 && freeStart.data.questions.length <= 6);
        const freeIds = freeStart.data.questions.map((q) => q.id);
        assert_1.default.strictEqual(new Set(freeIds).size, freeIds.length, 'Randomly sampled questions should be unique');
        createdSessionIds.push(freeStart.data.sessionId);
        console.log(`✓ Free practice random sampling passed (${freeIds.length} unique questions)`);
        // 4. 开启同步练习并提交（故意包含答错题 + 超时 320 秒异常值）
        const started = await jsonReq('/api/practice/start', {
            method: 'POST',
            token: studentToken,
            body: { mode: 'sync', subject: 'math', textbookNodeId: 'node_math_u2', limit: 6 },
        });
        assert_1.default.strictEqual(started.status, 200);
        assert_1.default.ok(started.data.questions.length >= 2);
        const q1 = started.data.questions[0];
        const q2 = started.data.questions[1];
        const origStemSet = new Set(started.data.questions.map((q) => q.stem.text));
        const submitted = await jsonReq('/api/practice/submit', {
            method: 'POST',
            token: studentToken,
            body: {
                sessionId: started.data.sessionId,
                answers: [
                    { questionId: q1.id, userAnswer: '9999', durationSec: 320 }, // 故意错 + 异常超时
                    { questionId: q2.id, userAnswer: '8888', durationSec: 8 }, // 故意错 + 很快（粗心型）
                ],
            },
        });
        assert_1.default.strictEqual(submitted.status, 200);
        assert_1.default.strictEqual(submitted.data.wrongCount, 2);
        assert_1.default.strictEqual(submitted.data.durationAnomalyFiltered, 1);
        assert_1.default.strictEqual(submitted.data.details[0].effectiveDurationSec, 180);
        console.log('✓ Practice submit & duration anomaly clamp (320s -> 180s) passed');
        // 4.1 重复交卷拦截检查（409 ALREADY_SUBMITTED）
        const dupSubmit = await jsonReq('/api/practice/submit', {
            method: 'POST',
            token: studentToken,
            body: {
                sessionId: started.data.sessionId,
                answers: [{ questionId: q1.id, userAnswer: '9999', durationSec: 5 }],
            },
        });
        assert_1.default.strictEqual(dupSubmit.status, 409);
        assert_1.default.strictEqual(dupSubmit.data.code, 'ALREADY_SUBMITTED');
        console.log('✓ Duplicate practice submit blocked (409 ALREADY_SUBMITTED) passed');
        // 5. 免费错题本可读
        const mistakeList = await jsonReq('/api/mistakes', { token: studentToken });
        assert_1.default.strictEqual(mistakeList.status, 200);
        assert_1.default.ok(mistakeList.data.items.length >= 2);
        const targetMistake = mistakeList.data.items[0];
        console.log(`✓ Free mistake list passed (${mistakeList.data.items.length} items)`);
        // 6. 标记错因（免费）
        const reasonRes = await jsonReq(`/api/mistakes/${targetMistake.id}/reason`, {
            method: 'PATCH',
            token: studentToken,
            body: { errorReason: 'careless' },
        });
        assert_1.default.strictEqual(reasonRes.status, 200);
        assert_1.default.strictEqual(reasonRes.data.errorReason, 'careless');
        // 7. 未开通会员拦截检查（403 PRO_REQUIRED）
        const blockedAnalytics = await jsonReq('/api/mistakes/analytics', { token: studentToken });
        assert_1.default.strictEqual(blockedAnalytics.status, 403);
        assert_1.default.strictEqual(blockedAnalytics.data.code, 'PRO_REQUIRED');
        const blockedVariant = await jsonReq('/api/mistakes/variant-practice', {
            method: 'POST',
            token: studentToken,
            body: { knowledgeTagId: targetMistake.knowledgeTag.id, count: 3 },
        });
        assert_1.default.strictEqual(blockedVariant.status, 403);
        assert_1.default.strictEqual(blockedVariant.data.code, 'PRO_REQUIRED');
        console.log('✓ Pro entitlement gate (403 PRO_REQUIRED) passed');
        // 8. 开启 7 天会员体验
        const toggled = await jsonReq('/api/auth/toggle-pro-trial', {
            method: 'POST',
            token: studentToken,
        });
        assert_1.default.strictEqual(toggled.status, 200);
        assert_1.default.strictEqual(toggled.data.isPro, true);
        // 9. 验证四象限统计与同类型错题排行
        const analytics = await jsonReq('/api/mistakes/analytics', { token: studentToken });
        assert_1.default.strictEqual(analytics.status, 200);
        assert_1.default.ok(analytics.data.byKnowledgeTag.length >= 1);
        assert_1.default.ok(analytics.data.summary.durationAnomalyFiltered >= 1);
        console.log(`✓ Analytics & 4-quadrant diagnosis passed (top tag: ${analytics.data.byKnowledgeTag[0].name} -> ${analytics.data.byKnowledgeTag[0].quadrant.label})`);
        // 10. 一键生成数学变式巩固题，并确认数值不与原题重复
        const variantRes = await jsonReq('/api/mistakes/variant-practice', {
            method: 'POST',
            token: studentToken,
            body: { knowledgeTagId: q1.knowledgeTagId, count: 3 },
        });
        assert_1.default.strictEqual(variantRes.status, 200);
        assert_1.default.strictEqual(variantRes.data.generatedType, 'dynamic_math');
        assert_1.default.strictEqual(variantRes.data.questions.length, 3);
        for (const vq of variantRes.data.questions) {
            assert_1.default.ok(!origStemSet.has(vq.stem.text), `Variant stem should differ from original: ${vq.stem.text}`);
            createdPrivateQuestionIds.push(vq.id);
        }
        createdSessionIds.push(variantRes.data.sessionId);
        console.log('✓ Dynamic math variant generator passed (3 unique variants)');
        // 10.1 语文/英语 shuffled_bank 变式题持久化与正确判分验证
        const cnTag = await prisma_1.prisma.knowledgeTag.findUnique({ where: { code: 'cn_polyphone' } });
        assert_1.default.ok(cnTag, 'cn_polyphone tag should exist');
        const cnVariantRes = await jsonReq('/api/mistakes/variant-practice', {
            method: 'POST',
            token: studentToken,
            body: { knowledgeTagId: cnTag.id, count: 2 },
        });
        assert_1.default.strictEqual(cnVariantRes.status, 200);
        assert_1.default.strictEqual(cnVariantRes.data.generatedType, 'shuffled_bank');
        assert_1.default.ok(cnVariantRes.data.questions.length >= 1);
        const cnQ = cnVariantRes.data.questions[0];
        const cnQDb = await prisma_1.prisma.question.findUnique({ where: { id: cnQ.id } });
        assert_1.default.ok(cnQDb && cnQDb.visibility === 'private', 'Shuffled question should be persisted as private');
        const cnExpected = JSON.parse(cnQDb.answerJson).value;
        const cnSubmit = await jsonReq('/api/practice/submit', {
            method: 'POST',
            token: studentToken,
            body: {
                sessionId: cnVariantRes.data.sessionId,
                answers: [{ questionId: cnQ.id, userAnswer: cnExpected, durationSec: 8 }],
            },
        });
        assert_1.default.strictEqual(cnSubmit.status, 200);
        assert_1.default.strictEqual(cnSubmit.data.correctCount, 1, 'Shuffled variant answer should grade as correct');
        for (const q of cnVariantRes.data.questions) {
            createdPrivateQuestionIds.push(q.id);
        }
        createdSessionIds.push(cnVariantRes.data.sessionId);
        console.log('✓ Shuffled choice variant persistence & grading passed');
        // 10.2 验证 review-due / export-sheet / recent sessions 接口
        const reviewDue = await jsonReq('/api/mistakes/review-due', { token: studentToken });
        assert_1.default.strictEqual(reviewDue.status, 200);
        assert_1.default.ok(typeof reviewDue.data.count === 'number');
        const exportSheet = await jsonReq('/api/mistakes/export-sheet', { token: studentToken });
        assert_1.default.strictEqual(exportSheet.status, 200);
        assert_1.default.ok(Array.isArray(exportSheet.data.items));
        const recentSessions = await jsonReq('/api/practice/sessions/recent', { token: studentToken });
        assert_1.default.strictEqual(recentSessions.status, 200);
        assert_1.default.ok(recentSessions.data.items.length >= 1);
        console.log('✓ review-due / export-sheet / recent sessions passed');
        // 11. 模拟上传合法头部的测试 MP3 并更新分段
        const fakeMp3 = Buffer.concat([
            Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x00'),
            Buffer.from([0xff, 0xfb, 0x90, 0x64]),
            Buffer.alloc(256, 0x00),
        ]);
        const form = new FormData();
        form.append('file', new Blob([fakeMp3], { type: 'audio/mpeg' }), 'smoke-test.mp3');
        form.append('title', '冒烟测试家听');
        form.append('durationSec', '30');
        form.append('repeatCount', '2');
        form.append('pauseSec', '6');
        form.append('wordsText', '清晨\n绒球\n鲜艳');
        const uploadRes = await fetch(`${baseUrl}/api/audio/upload`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${studentToken}` },
            body: form,
        });
        assert_1.default.strictEqual(uploadRes.status, 201);
        const uploaded = await uploadRes.json();
        createdDictationId = uploaded.id;
        assert_1.default.strictEqual(uploaded.segments.length, 3);
        if (uploaded.fileUrl) {
            const filename = String(uploaded.fileUrl).split('/').pop();
            if (filename)
                uploadedFilePath = path_1.default.resolve(__dirname, '../uploads', filename);
        }
        const patchAudio = await jsonReq(`/api/audio/${uploaded.id}`, {
            method: 'PATCH',
            token: studentToken,
            body: { repeatCount: 3, pauseSec: 8, wordsText: '清晨\n绒球\n鲜艳\n安静' },
        });
        assert_1.default.strictEqual(patchAudio.status, 200);
        assert_1.default.strictEqual(patchAudio.data.repeatCount, 3);
        assert_1.default.strictEqual(patchAudio.data.segments.length, 4);
        console.log('✓ MP3 upload & segment update passed');
        // 11.1 家听核对记录写入与查询
        const logRes = await jsonReq(`/api/audio/${uploaded.id}/log`, {
            method: 'POST',
            token: studentToken,
            body: { totalWords: 4, wrongWords: ['绒球'], durationSec: 45 },
        });
        assert_1.default.strictEqual(logRes.status, 201);
        const logsRes = await jsonReq(`/api/audio/${uploaded.id}/logs`, { token: studentToken });
        assert_1.default.strictEqual(logsRes.status, 200);
        assert_1.default.ok(logsRes.data.items.length >= 1);
        assert_1.default.deepStrictEqual(logsRes.data.items[0].wrongWords, ['绒球']);
        console.log('✓ Audio practice log create & list passed');
        // 11.2 伪造非 MP3 文件头上传拦截（400 INVALID_AUDIO）
        const fakeBadForm = new FormData();
        fakeBadForm.append('file', new Blob([Buffer.from('not-an-mp3-file')], { type: 'audio/mpeg' }), 'fake.mp3');
        fakeBadForm.append('title', '伪造音频');
        const badUploadRes = await fetch(`${baseUrl}/api/audio/upload`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${studentToken}` },
            body: fakeBadForm,
        });
        assert_1.default.strictEqual(badUploadRes.status, 400);
        const badUploadData = await badUploadRes.json();
        assert_1.default.strictEqual(badUploadData.code, 'INVALID_AUDIO');
        console.log('✓ Fake MP3 header rejected (400 INVALID_AUDIO) passed');
        // 12. 教师建班 -> 学生入班 -> 教师布置作业 -> 班级统计
        const teacherLogin = await jsonReq('/api/auth/demo-login', {
            method: 'POST',
            body: { role: 'teacher', platform: 'local' },
        });
        const teacherToken = teacherLogin.data.token;
        const newClass = await jsonReq('/api/teacher/classes', {
            method: 'POST',
            token: teacherToken,
            body: { name: '冒烟测试班', grade: 3 },
        });
        assert_1.default.strictEqual(newClass.status, 201);
        createdClassId = newClass.data.id;
        const joinRes = await jsonReq('/api/teacher/classes/join', {
            method: 'POST',
            token: studentToken,
            body: { joinCode: newClass.data.joinCode, studentName: '小豆芽' },
        });
        assert_1.default.strictEqual(joinRes.status, 200);
        const assignment = await jsonReq('/api/teacher/assignments', {
            method: 'POST',
            token: teacherToken,
            body: {
                classId: createdClassId,
                title: '冒烟测试组合任务',
                textbookNodeId: 'node_math_u2',
                dictationId: createdDictationId,
                dueDays: 3,
            },
        });
        assert_1.default.strictEqual(assignment.status, 201);
        createdAssignmentId = assignment.data.id;
        const stats = await jsonReq(`/api/teacher/classes/${createdClassId}/stats`, {
            token: teacherToken,
        });
        assert_1.default.strictEqual(stats.status, 200);
        assert_1.default.strictEqual(stats.data.classroom.totalStudents, 1);
        assert_1.default.ok(stats.data.assignmentStats.length === 1);
        console.log('✓ Teacher class / join / assignment / stats passed');
        // 12.1 越权拦截验证
        const stuCreateAssign = await jsonReq('/api/teacher/assignments', {
            method: 'POST',
            token: studentToken,
            body: { classId: createdClassId, title: '越权测试作业', textbookNodeId: 'node_math_u2' },
        });
        assert_1.default.strictEqual(stuCreateAssign.status, 403);
        const stuStats = await jsonReq(`/api/teacher/classes/${createdClassId}/stats`, {
            token: studentToken,
        });
        assert_1.default.strictEqual(stuStats.status, 403);
        const teacherPatchStuAudio = await jsonReq(`/api/audio/${createdDictationId}`, {
            method: 'PATCH',
            token: teacherToken,
            body: { title: '越权修改' },
        });
        assert_1.default.strictEqual(teacherPatchStuAudio.status, 403);
        const teacherDelStuAudio = await jsonReq(`/api/audio/${createdDictationId}`, {
            method: 'DELETE',
            token: teacherToken,
        });
        assert_1.default.strictEqual(teacherDelStuAudio.status, 403);
        console.log('✓ Authorization boundaries (403) passed');
        // 12.1.1 小程序登录 dev fallback 检查
        const miniappRes = await jsonReq('/api/auth/miniapp-login', {
            method: 'POST',
            body: { platform: 'weixin', code: 'smoke_code_123', nickname: '小程序测试' },
        });
        assert_1.default.strictEqual(miniappRes.status, 200);
        assert_1.default.ok(miniappRes.data.token);
        assert_1.default.strictEqual(miniappRes.data.isDevFallback, true);
        createdMiniappUserId = miniappRes.data.user.id;
        console.log('✓ Miniapp login dev fallback passed');
        // 12.1.2 创建者删除家听任务并校验本地文件被清理
        const delAudioRes = await jsonReq(`/api/audio/${createdDictationId}`, {
            method: 'DELETE',
            token: studentToken,
        });
        assert_1.default.strictEqual(delAudioRes.status, 200);
        assert_1.default.strictEqual(delAudioRes.data.ok, true);
        if (uploadedFilePath) {
            assert_1.default.strictEqual(fs_1.default.existsSync(uploadedFilePath), false, 'Uploaded MP3 should be deleted');
            uploadedFilePath = null;
        }
        createdDictationId = null;
        console.log('✓ Audio dictation delete & file cleanup passed');
        // 12.1.3 整卷模式：获取押题密卷 -> 开考 -> 交卷 -> 家长操作题评分 -> 临时导入/删除
        const papersRes = await jsonReq('/api/papers');
        assert_1.default.strictEqual(papersRes.status, 200);
        const final2 = papersRes.data.items.find((p) => p.id === 'paper_g3_math_s1_final2');
        assert_1.default.ok(final2, 'Seeded exam paper should exist');
        assert_1.default.strictEqual(final2.totalScore, 100);
        assert_1.default.strictEqual(final2.sectionCount, 6);
        const paperStart = await jsonReq('/api/practice/start', {
            method: 'POST',
            token: studentToken,
            body: { mode: 'paper', paperId: final2.id },
        });
        assert_1.default.strictEqual(paperStart.status, 200);
        assert_1.default.strictEqual(paperStart.data.totalScore, 100);
        const manualQ = paperStart.data.questions.find((q) => q.questionType === 'manual');
        assert_1.default.ok(manualQ, 'Paper should contain manual questions');
        const unitQ = paperStart.data.questions.find((q) => q.orderNo === '1(1)');
        const paperSubmit = await jsonReq('/api/practice/submit', {
            method: 'POST',
            token: studentToken,
            body: {
                sessionId: paperStart.data.sessionId,
                answers: [
                    { questionId: unitQ.id, userAnswer: '千米', durationSec: 10 },
                    { questionId: manualQ.id, userAnswer: '已拍照上传', durationSec: 60 },
                ],
            },
        });
        assert_1.default.strictEqual(paperSubmit.status, 200);
        assert_1.default.strictEqual(paperSubmit.data.pendingManualCount, 1);
        assert_1.default.strictEqual(paperSubmit.data.score, 1, 'unitQ is 1 point');
        const gradeRes = await jsonReq(`/api/practice/sessions/${paperStart.data.sessionId}/grade-manual`, {
            method: 'POST',
            token: studentToken,
            body: {
                grades: [{ questionId: manualQ.id, earnedPoints: manualQ.points, isCorrect: true }],
            },
        });
        assert_1.default.strictEqual(gradeRes.status, 200);
        assert_1.default.strictEqual(gradeRes.data.score, 1 + manualQ.points);
        createdSessionIds.push(paperStart.data.sessionId);
        const impRes = await jsonReq('/api/papers/import', {
            method: 'POST',
            token: teacherToken,
            body: {
                title: '冒烟测试导入卷',
                subject: 'math',
                grade: 3,
                semester: 1,
                totalScore: 10,
                durationSec: 600,
                hasAnswerPdf: false,
                sections: [
                    {
                        title: '一、计算',
                        totalPoints: 10,
                        questions: [
                            { orderNo: '1', points: 10, questionType: 'calc', inputMode: 'number', stemText: '12+34=?', answerValue: '46', analysis: '46', aiEstimated: true },
                        ],
                    },
                ],
            },
        });
        assert_1.default.strictEqual(impRes.status, 201);
        const delPaperRes = await jsonReq(`/api/papers/${impRes.data.paper.id}`, {
            method: 'DELETE',
            token: teacherToken,
        });
        assert_1.default.strictEqual(delPaperRes.status, 200);
        console.log('✓ Exam paper start/submit/manual-grade/import/delete passed');
        // 12.2 个人资料 & 家长锁密码修改并还原
        const origMe = await jsonReq('/api/auth/me', { token: studentToken });
        const profRes = await jsonReq('/api/auth/profile', {
            method: 'PATCH',
            token: studentToken,
            body: { nickname: '测试昵称', grade: 4, textbookEdition: '北师大版' },
        });
        assert_1.default.strictEqual(profRes.status, 200);
        assert_1.default.strictEqual(profRes.data.nickname, '测试昵称');
        assert_1.default.strictEqual(profRes.data.grade, 4);
        const pinRes = await jsonReq('/api/auth/parent-pin', {
            method: 'PATCH',
            token: studentToken,
            body: { oldPin: '1234', newPin: '5678' },
        });
        assert_1.default.strictEqual(pinRes.status, 200);
        const verifyNew = await jsonReq('/api/auth/verify-parent-pin', {
            method: 'POST',
            token: studentToken,
            body: { pin: '5678' },
        });
        assert_1.default.strictEqual(verifyNew.data.ok, true);
        // 还原演示账号资料与默认家长锁
        await jsonReq('/api/auth/parent-pin', {
            method: 'PATCH',
            token: studentToken,
            body: { oldPin: '5678', newPin: '1234' },
        });
        await jsonReq('/api/auth/profile', {
            method: 'PATCH',
            token: studentToken,
            body: {
                nickname: origMe.data.nickname,
                grade: origMe.data.grade,
                textbookEdition: origMe.data.textbookEdition,
            },
        });
        console.log('✓ Profile & parent PIN update passed');
        // 还原学生演示账号为免费状态，方便用户打开前端直接体验收费墙
        await jsonReq('/api/auth/toggle-pro-trial', { method: 'POST', token: studentToken });
        console.log('\n🎉 ALL SMOKE TESTS PASSED!');
    }
    finally {
        // 清理测试产物，不污染 uploads 和演示班级列表
        if (uploadedFilePath && fs_1.default.existsSync(uploadedFilePath)) {
            fs_1.default.unlinkSync(uploadedFilePath);
        }
        if (createdAssignmentId) {
            await prisma_1.prisma.assignment.delete({ where: { id: createdAssignmentId } }).catch(() => { });
        }
        if (createdDictationId) {
            await prisma_1.prisma.audioPracticeLog.deleteMany({ where: { dictationId: createdDictationId } }).catch(() => { });
            await prisma_1.prisma.audioDictation.delete({ where: { id: createdDictationId } }).catch(() => { });
        }
        if (createdSessionIds.length > 0) {
            await prisma_1.prisma.answerRecord.deleteMany({ where: { sessionId: { in: createdSessionIds } } }).catch(() => { });
            await prisma_1.prisma.practiceSession.deleteMany({ where: { id: { in: createdSessionIds } } }).catch(() => { });
        }
        if (createdPrivateQuestionIds.length > 0) {
            await prisma_1.prisma.answerRecord.deleteMany({ where: { questionId: { in: createdPrivateQuestionIds } } }).catch(() => { });
            await prisma_1.prisma.mistakeItem.deleteMany({ where: { questionId: { in: createdPrivateQuestionIds } } }).catch(() => { });
            await prisma_1.prisma.question.deleteMany({ where: { id: { in: createdPrivateQuestionIds } } }).catch(() => { });
        }
        if (createdClassId) {
            await prisma_1.prisma.classMember.deleteMany({ where: { classId: createdClassId } }).catch(() => { });
            await prisma_1.prisma.classroom.delete({ where: { id: createdClassId } }).catch(() => { });
        }
        if (createdMiniappUserId) {
            await prisma_1.prisma.user.delete({ where: { id: createdMiniappUserId } }).catch(() => { });
        }
        await prisma_1.prisma.$disconnect();
        server.close();
    }
}
main().catch((err) => {
    console.error('❌ Smoke test failed:', err);
    process.exit(1);
});
