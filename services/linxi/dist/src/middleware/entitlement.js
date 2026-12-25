"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireProMember = requireProMember;
const auth_1 = require("./auth");
function requireProMember(feature) {
    return (req, res, next) => {
        const user = req.authUser;
        if (!user) {
            res.status(401).json({ code: 'UNAUTHORIZED', message: '请先登录' });
            return;
        }
        if (!(0, auth_1.isActivePro)(user)) {
            res.status(403).json({
                code: 'PRO_REQUIRED',
                feature,
                message: '该功能属于学情会员增值服务，开通后可解锁深度诊断、变式巩固题与遗忘曲线复习计划。',
            });
            return;
        }
        next();
    };
}
