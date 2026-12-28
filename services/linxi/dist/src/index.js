"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config(process.env.ENV_FILE ? { path: process.env.ENV_FILE } : undefined);
const path_1 = __importDefault(require("path"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const zod_1 = require("zod");
const auth_1 = require("./routes/auth");
const textbooks_1 = require("./routes/textbooks");
const practice_1 = require("./routes/practice");
const mistakes_1 = require("./routes/mistakes");
const audio_1 = require("./routes/audio");
const teacher_1 = require("./routes/teacher");
const papers_1 = require("./routes/papers");
function createApp() {
    const app = (0, express_1.default)();
    app.use((0, cors_1.default)());
    app.use(express_1.default.json({ limit: '5mb' }));
    const uploadDir = path_1.default.resolve(process.env.UPLOAD_DIR || path_1.default.resolve(process.cwd(), 'uploads'));
    app.use('/uploads', express_1.default.static(uploadDir));
    for (const assetsDir of [
        path_1.default.resolve(process.cwd(), 'assets'),
        path_1.default.resolve(__dirname, '../assets'),
        path_1.default.resolve(__dirname, '../../assets'),
    ]) {
        app.use('/uploads', express_1.default.static(assetsDir));
    }
    app.get('/api/health', (_req, res) => {
        res.json({
            status: 'ok',
            service: 'linxi-server',
            timestamp: new Date().toISOString(),
        });
    });
    app.use('/api/auth', auth_1.authRouter);
    app.use('/api/textbooks', textbooks_1.textbooksRouter);
    app.use('/api/practice', practice_1.practiceRouter);
    app.use('/api/mistakes', mistakes_1.mistakesRouter);
    app.use('/api/audio', audio_1.audioRouter);
    app.use('/api/teacher', teacher_1.teacherRouter);
    app.use('/api/papers', papers_1.papersRouter);
    // 统一错误处理
    app.use((err, _req, res, _next) => {
        if (err instanceof zod_1.ZodError) {
            res.status(400).json({
                code: 'VALIDATION_ERROR',
                message: '请求参数格式不正确',
                issues: err.issues,
            });
            return;
        }
        const message = err instanceof Error ? err.message : '服务器内部错误';
        console.error('[API Error]', err);
        res.status(500).json({ code: 'INTERNAL_ERROR', message });
    });
    return app;
}
if (require.main === module) {
    const port = Number(process.env.PORT) || 3001;
    const host = process.env.HOST;
    const app = createApp();
    const onListen = () => {
        console.log(`Linxi server running at http://${host || 'localhost'}:${port}`);
    };
    if (host) {
        app.listen(port, host, onListen);
    }
    else {
        app.listen(port, onListen);
    }
}
