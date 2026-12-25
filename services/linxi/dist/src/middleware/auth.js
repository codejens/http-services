"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.signToken = signToken;
exports.requireAuth = requireAuth;
exports.isActivePro = isActivePro;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const prisma_1 = require("../lib/prisma");
const JWT_SECRET = process.env.JWT_SECRET || 'linxi-dev-secret-change-in-production';
function signToken(userId) {
    return jsonwebtoken_1.default.sign({ sub: userId }, JWT_SECRET, { expiresIn: '30d' });
}
async function requireAuth(req, res, next) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            res.status(401).json({ code: 'UNAUTHORIZED', message: '请先登录' });
            return;
        }
        const token = authHeader.slice(7);
        const payload = jsonwebtoken_1.default.verify(token, JWT_SECRET);
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: payload.sub },
            select: {
                id: true,
                openid: true,
                nickname: true,
                role: true,
                grade: true,
                textbookEdition: true,
                membershipTier: true,
                membershipExpireAt: true,
                platform: true,
            },
        });
        if (!user) {
            res.status(401).json({ code: 'UNAUTHORIZED', message: '用户不存在，请重新登录' });
            return;
        }
        req.authUser = user;
        next();
    }
    catch {
        res.status(401).json({ code: 'UNAUTHORIZED', message: '登录态已过期，请重新登录' });
    }
}
function isActivePro(user) {
    if (user.membershipTier !== 'pro')
        return false;
    if (!user.membershipExpireAt)
        return true;
    return user.membershipExpireAt.getTime() > Date.now();
}
