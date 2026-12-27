"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadConfig = loadConfig;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
function loadEnvFileIfExists() {
    const candidate = process.env.ENV_FILE
        ? node_path_1.default.resolve(process.env.ENV_FILE)
        : node_path_1.default.resolve(process.cwd(), '.env');
    if (!node_fs_1.default.existsSync(candidate)) {
        return;
    }
    const content = node_fs_1.default.readFileSync(candidate, 'utf8');
    const lines = content.split(/\r?\n/);
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#'))
            continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx <= 0)
            continue;
        const key = line.slice(0, eqIdx).trim();
        if (!key || process.env[key] !== undefined)
            continue;
        let value = line.slice(eqIdx + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"'))
            || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        process.env[key] = value;
    }
}
function loadConfig() {
    loadEnvFileIfExists();
    const rawPort = Number(process.env.PORT);
    const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 3756;
    const host = process.env.HOST || '127.0.0.1';
    const envToken = process.env.ADMIN_TOKEN;
    const adminToken = envToken && envToken.length > 0 ? envToken : 'dev-admin-token';
    const dataFile = node_path_1.default.resolve(process.cwd(), process.env.DATA_FILE || './data/db.json');
    const corsOrigin = process.env.CORS_ORIGIN || '*';
    return {
        port,
        host,
        adminToken,
        isDefaultToken: !envToken,
        dataFile,
        corsOrigin,
    };
}
