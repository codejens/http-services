"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
exports.authRouter = (0, express_1.Router)();
const demoLoginSchema = zod_1.z.object({
    role: zod_1.z.enum(['student', 'teacher']).default('student'),
    platform: zod_1.z.enum(['weixin', 'toutiao', 'local', 'h5', 'app']).default('local'),
});
// 开发演示登录（直接返回真实 JWT）
exports.authRouter.post('/demo-login', async (req, res, next) => {
    try {
        const parsed = demoLoginSchema.parse(req.body ?? {});
        const openid = parsed.role === 'teacher' ? 'demo_teacher' : 'demo_student';
        let user = await prisma_1.prisma.user.findUnique({ where: { openid } });
        if (!user) {
            user = await prisma_1.prisma.user.create({
                data: {
                    openid,
                    platform: parsed.platform === 'h5' || parsed.platform === 'app' ? 'local' : parsed.platform,
                    nickname: parsed.role === 'teacher' ? '林老师' : '小豆芽同学',
                    role: parsed.role,
                    grade: 3,
                    textbookEdition: '人教版',
                    membershipTier: parsed.role === 'teacher' ? 'pro' : 'free',
                },
            });
        }
        const token = (0, auth_1.signToken)(user.id);
        res.json({
            token,
            user: {
                id: user.id,
                openid: user.openid,
                nickname: user.nickname,
                role: user.role,
                grade: user.grade,
                textbookEdition: user.textbookEdition,
                membershipTier: user.membershipTier,
                membershipExpireAt: user.membershipExpireAt,
                isPro: (0, auth_1.isActivePro)(user),
            },
        });
    }
    catch (err) {
        next(err);
    }
});
// 微信 / 抖音小程序真实登录接口（配置密钥后自动走官方 code2session）
const miniappLoginSchema = zod_1.z.object({
    platform: zod_1.z.enum(['weixin', 'toutiao']),
    code: zod_1.z.string().min(1),
    nickname: zod_1.z.string().optional(),
});
async function resolveMiniappOpenid(platform, code) {
    if (platform === 'weixin' && process.env.WEIXIN_APPID && process.env.WEIXIN_SECRET) {
        const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${encodeURIComponent(process.env.WEIXIN_APPID)}&secret=${encodeURIComponent(process.env.WEIXIN_SECRET)}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;
        const resp = await fetch(url);
        const data = (await resp.json());
        if (!data.openid || (data.errcode && data.errcode !== 0)) {
            throw new Error(`微信登录失败：${data.errmsg || '未获取到 openid'}`);
        }
        return { openid: `wx_${data.openid}`, isDevFallback: false };
    }
    if (platform === 'toutiao' && process.env.TOUTIAO_APPID && process.env.TOUTIAO_SECRET) {
        const resp = await fetch('https://developer.toutiao.com/api/apps/v2/jscode2session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                appid: process.env.TOUTIAO_APPID,
                secret: process.env.TOUTIAO_SECRET,
                code,
            }),
        });
        const data = (await resp.json());
        if (!data.data?.openid || (data.err_no && data.err_no !== 0)) {
            throw new Error(`抖音登录失败：${data.err_tips || '未获取到 openid'}`);
        }
        return { openid: `tt_${data.data.openid}`, isDevFallback: false };
    }
    if (process.env.NODE_ENV === 'production') {
        const err = new Error('服务端尚未配置小程序登录密钥');
        err.statusCode = 503;
        err.code = 'MINIAPP_AUTH_NOT_CONFIGURED';
        throw err;
    }
    return { openid: `${platform}_${code}`, isDevFallback: true };
}
exports.authRouter.post('/miniapp-login', async (req, res, next) => {
    try {
        const parsed = miniappLoginSchema.parse(req.body);
        let resolved;
        try {
            resolved = await resolveMiniappOpenid(parsed.platform, parsed.code);
        }
        catch (e) {
            if (e?.statusCode === 503) {
                res.status(503).json({ code: e.code || 'MINIAPP_AUTH_NOT_CONFIGURED', message: e.message });
                return;
            }
            res.status(401).json({ code: 'MINIAPP_LOGIN_FAILED', message: e?.message || '小程序登录失败' });
            return;
        }
        let user = await prisma_1.prisma.user.findUnique({ where: { openid: resolved.openid } });
        if (!user) {
            user = await prisma_1.prisma.user.create({
                data: {
                    openid: resolved.openid,
                    platform: parsed.platform,
                    nickname: parsed.nickname || '灵犀同学',
                    role: 'student',
                    grade: 3,
                    textbookEdition: '人教版',
                    membershipTier: 'free',
                },
            });
        }
        const token = (0, auth_1.signToken)(user.id);
        res.json({
            token,
            isDevFallback: resolved.isDevFallback,
            user: {
                id: user.id,
                openid: user.openid,
                nickname: user.nickname,
                role: user.role,
                grade: user.grade,
                textbookEdition: user.textbookEdition,
                membershipTier: user.membershipTier,
                membershipExpireAt: user.membershipExpireAt,
                isPro: (0, auth_1.isActivePro)(user),
            },
            ...(resolved.isDevFallback
                ? { notice: '未配置 AppID/Secret，当前使用开发占位 openid。' }
                : {}),
        });
    }
    catch (err) {
        next(err);
    }
});
exports.authRouter.get('/me', auth_1.requireAuth, async (req, res) => {
    const user = req.authUser;
    res.json({
        id: user.id,
        openid: user.openid,
        nickname: user.nickname,
        role: user.role,
        grade: user.grade,
        textbookEdition: user.textbookEdition,
        membershipTier: user.membershipTier,
        membershipExpireAt: user.membershipExpireAt,
        isPro: (0, auth_1.isActivePro)(user),
    });
});
// 演示体验：一键切换 免费版 / 7 天会员体验
exports.authRouter.post('/toggle-pro-trial', auth_1.requireAuth, async (req, res, next) => {
    try {
        const user = req.authUser;
        const currentPro = (0, auth_1.isActivePro)(user);
        const nextTier = currentPro ? 'free' : 'pro';
        const nextExpire = nextTier === 'pro' ? new Date(Date.now() + 7 * 86400_000) : null;
        const updated = await prisma_1.prisma.user.update({
            where: { id: user.id },
            data: {
                membershipTier: nextTier,
                membershipExpireAt: nextExpire,
            },
        });
        res.json({
            membershipTier: updated.membershipTier,
            membershipExpireAt: updated.membershipExpireAt,
            isPro: (0, auth_1.isActivePro)(updated),
            message: nextTier === 'pro'
                ? '已开启 7 天学情会员体验，现可解锁四象限诊断与变式巩固题！'
                : '已切换回免费版，可体验收费权益拦截提示。',
        });
    }
    catch (err) {
        next(err);
    }
});
const pinSchema = zod_1.z.object({
    pin: zod_1.z.string().min(4).max(8),
});
exports.authRouter.post('/verify-parent-pin', auth_1.requireAuth, async (req, res, next) => {
    try {
        const { pin } = pinSchema.parse(req.body);
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: req.authUser.id },
            select: { parentPin: true },
        });
        const ok = user?.parentPin === pin;
        res.json({ ok, message: ok ? '家长验证通过' : '家长锁密码不正确（演示默认 1234）' });
    }
    catch (err) {
        next(err);
    }
});
const profileUpdateSchema = zod_1.z.object({
    nickname: zod_1.z.string().trim().min(1).max(20).optional(),
    grade: zod_1.z.number().int().min(1).max(6).optional(),
    textbookEdition: zod_1.z.string().trim().min(1).max(20).optional(),
});
exports.authRouter.patch('/profile', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = profileUpdateSchema.parse(req.body ?? {});
        const updated = await prisma_1.prisma.user.update({
            where: { id: req.authUser.id },
            data: {
                ...(parsed.nickname !== undefined ? { nickname: parsed.nickname } : {}),
                ...(parsed.grade !== undefined ? { grade: parsed.grade } : {}),
                ...(parsed.textbookEdition !== undefined ? { textbookEdition: parsed.textbookEdition } : {}),
            },
        });
        res.json({
            id: updated.id,
            openid: updated.openid,
            nickname: updated.nickname,
            role: updated.role,
            grade: updated.grade,
            textbookEdition: updated.textbookEdition,
            membershipTier: updated.membershipTier,
            membershipExpireAt: updated.membershipExpireAt,
            isPro: (0, auth_1.isActivePro)(updated),
        });
    }
    catch (err) {
        next(err);
    }
});
const updatePinSchema = zod_1.z.object({
    oldPin: zod_1.z.string().min(4).max(8),
    newPin: zod_1.z.string().min(4).max(8),
});
exports.authRouter.patch('/parent-pin', auth_1.requireAuth, async (req, res, next) => {
    try {
        const parsed = updatePinSchema.parse(req.body ?? {});
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: req.authUser.id },
            select: { parentPin: true },
        });
        if (user?.parentPin !== parsed.oldPin) {
            res.status(400).json({ code: 'INVALID_PIN', message: '原家长锁密码不正确' });
            return;
        }
        await prisma_1.prisma.user.update({
            where: { id: req.authUser.id },
            data: { parentPin: parsed.newPin },
        });
        res.json({ ok: true, message: '家长锁密码已更新' });
    }
    catch (err) {
        next(err);
    }
});
