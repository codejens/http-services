"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createServer = createServer;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_http_1 = __importDefault(require("node:http"));
const node_url_1 = require("node:url");
const adminHtml_1 = require("./adminHtml");
function extractBearerToken(req) {
    const header = req.headers.authorization;
    if (!header || typeof header !== 'string')
        return '';
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    return match ? match[1].trim() : '';
}
function safeEqual(a, b) {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length)
        return false;
    return node_crypto_1.default.timingSafeEqual(bufA, bufB);
}
function sendJson(res, status, payload, corsOrigin, extraHeaders) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': corsOrigin,
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        ...extraHeaders,
    });
    res.end(body);
}
function readJsonBody(req, maxBytes = 1024 * 1024) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > maxBytes) {
                reject(new Error('Request body too large'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8').trim();
            if (!raw) {
                resolve({});
                return;
            }
            try {
                resolve(JSON.parse(raw));
            }
            catch {
                reject(new Error('Invalid JSON body'));
            }
        });
        req.on('error', reject);
    });
}
function createServer(store, config) {
    const isAdminAuth = (req) => {
        const token = extractBearerToken(req);
        if (!token)
            return false;
        return safeEqual(token, config.adminToken);
    };
    const canPublishToApp = (req, appId) => {
        if (isAdminAuth(req))
            return true;
        const token = extractBearerToken(req);
        if (!token)
            return false;
        const project = store.getProject(appId);
        if (!project)
            return false;
        return safeEqual(token, project.publishToken);
    };
    return node_http_1.default.createServer(async (req, res) => {
        const method = (req.method || 'GET').toUpperCase();
        const urlObj = new node_url_1.URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        const pathname = urlObj.pathname;
        if (method === 'OPTIONS') {
            res.writeHead(204, {
                'Access-Control-Allow-Origin': config.corsOrigin,
                'Access-Control-Allow-Headers': 'Content-Type, Authorization',
                'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
            });
            res.end();
            return;
        }
        try {
            // Health check
            if (method === 'GET' && pathname === '/health') {
                sendJson(res, 200, { code: 0, status: 'ok', time: new Date().toISOString() }, config.corsOrigin);
                return;
            }
            // Built-in Web Admin UI
            if (method === 'GET' && (pathname === '/' || pathname === '/admin')) {
                res.writeHead(200, {
                    'Content-Type': 'text/html; charset=utf-8',
                    'Cache-Control': 'no-store',
                });
                res.end(adminHtml_1.ADMIN_HTML);
                return;
            }
            // Public Client Config Query
            if (method === 'GET' && pathname === '/api/v1/res/config') {
                const appId = (urlObj.searchParams.get('appId') || '').trim();
                const env = (urlObj.searchParams.get('env') || 'prod').trim() || 'prod';
                const platform = (urlObj.searchParams.get('platform') || 'all').trim() || 'all';
                const appVersion = (urlObj.searchParams.get('appVersion') || '*').trim() || '*';
                if (!appId) {
                    sendJson(res, 400, { code: 400, message: 'appId is required' }, config.corsOrigin);
                    return;
                }
                const data = store.resolveClientConfig(appId, env, platform, appVersion);
                if (!data) {
                    sendJson(res, 404, { code: 404, message: 'No active release found for this query' }, config.corsOrigin);
                    return;
                }
                sendJson(res, 200, { code: 0, data }, config.corsOrigin);
                return;
            }
            // Admin: Projects list
            if (method === 'GET' && pathname === '/api/v1/admin/projects') {
                if (!isAdminAuth(req)) {
                    sendJson(res, 401, { code: 401, message: 'Unauthorized' }, config.corsOrigin);
                    return;
                }
                sendJson(res, 200, { code: 0, data: store.listProjects() }, config.corsOrigin);
                return;
            }
            // Admin: Create or update project
            if (method === 'POST' && pathname === '/api/v1/admin/projects') {
                if (!isAdminAuth(req)) {
                    sendJson(res, 401, { code: 401, message: 'Unauthorized' }, config.corsOrigin);
                    return;
                }
                const body = await readJsonBody(req);
                if (!body.appId || !body.name || !body.defaultCdnUrl) {
                    sendJson(res, 400, { code: 400, message: 'appId, name and defaultCdnUrl are required' }, config.corsOrigin);
                    return;
                }
                const project = store.upsertProject({
                    appId: body.appId,
                    name: body.name,
                    defaultCdnUrl: body.defaultCdnUrl,
                    rcloneRemote: body.rcloneRemote,
                    publishToken: body.publishToken,
                });
                sendJson(res, 200, { code: 0, data: project }, config.corsOrigin);
                return;
            }
            // Admin: Delete project
            const deleteProjectMatch = /^\/api\/v1\/admin\/projects\/([^/]+)$/.exec(pathname);
            if (method === 'DELETE' && deleteProjectMatch) {
                if (!isAdminAuth(req)) {
                    sendJson(res, 401, { code: 401, message: 'Unauthorized' }, config.corsOrigin);
                    return;
                }
                const appId = decodeURIComponent(deleteProjectMatch[1]);
                const ok = store.deleteProject(appId);
                if (!ok) {
                    sendJson(res, 404, { code: 404, message: 'Project not found' }, config.corsOrigin);
                    return;
                }
                sendJson(res, 200, { code: 0, data: { deleted: appId } }, config.corsOrigin);
                return;
            }
            // Admin: List releases
            if (method === 'GET' && pathname === '/api/v1/admin/releases') {
                if (!isAdminAuth(req)) {
                    sendJson(res, 401, { code: 401, message: 'Unauthorized' }, config.corsOrigin);
                    return;
                }
                const appId = urlObj.searchParams.get('appId') || undefined;
                const env = urlObj.searchParams.get('env') || undefined;
                const platform = urlObj.searchParams.get('platform') || undefined;
                const activeOnly = urlObj.searchParams.get('activeOnly') === 'true'
                    || urlObj.searchParams.get('activeOnly') === '1';
                sendJson(res, 200, { code: 0, data: store.listReleases({ appId, env, platform, activeOnly }) }, config.corsOrigin);
                return;
            }
            // Admin or Project PublishToken: Create release
            if (method === 'POST' && pathname === '/api/v1/admin/releases') {
                const body = await readJsonBody(req);
                const appId = (body.appId || '').trim();
                if (!appId) {
                    if (!isAdminAuth(req)) {
                        sendJson(res, 401, { code: 401, message: 'Unauthorized' }, config.corsOrigin);
                        return;
                    }
                    sendJson(res, 400, { code: 400, message: 'appId is required' }, config.corsOrigin);
                    return;
                }
                if (!canPublishToApp(req, appId)) {
                    sendJson(res, 401, { code: 401, message: 'Unauthorized' }, config.corsOrigin);
                    return;
                }
                if (!body.resVersion || !body.manifestFile) {
                    sendJson(res, 400, { code: 400, message: 'resVersion and manifestFile are required' }, config.corsOrigin);
                    return;
                }
                const activate = body.activate !== undefined ? Boolean(body.activate) : true;
                const release = store.createRelease({
                    appId,
                    env: body.env,
                    platform: body.platform,
                    appVersion: body.appVersion,
                    resVersion: body.resVersion,
                    manifestFile: body.manifestFile,
                    cdnUrl: body.cdnUrl,
                    fileCount: body.fileCount,
                    totalBytes: body.totalBytes,
                    remark: body.remark,
                    extra: body.extra,
                }, activate);
                sendJson(res, 200, { code: 0, data: release }, config.corsOrigin);
                return;
            }
            // Admin or Project PublishToken: Activate / rollback release
            const activateMatch = /^\/api\/v1\/admin\/releases\/([^/]+)\/activate$/.exec(pathname);
            if (method === 'POST' && activateMatch) {
                const id = decodeURIComponent(activateMatch[1]);
                const existing = store.getRelease(id);
                if (!existing) {
                    if (!isAdminAuth(req)) {
                        sendJson(res, 401, { code: 401, message: 'Unauthorized' }, config.corsOrigin);
                        return;
                    }
                    sendJson(res, 404, { code: 404, message: 'Release not found' }, config.corsOrigin);
                    return;
                }
                if (!canPublishToApp(req, existing.appId)) {
                    sendJson(res, 401, { code: 401, message: 'Unauthorized' }, config.corsOrigin);
                    return;
                }
                const activated = store.activateRelease(id);
                sendJson(res, 200, { code: 0, data: activated }, config.corsOrigin);
                return;
            }
            // Admin: Patch release metadata
            const patchMatch = /^\/api\/v1\/admin\/releases\/([^/]+)$/.exec(pathname);
            if (method === 'PATCH' && patchMatch) {
                if (!isAdminAuth(req)) {
                    sendJson(res, 401, { code: 401, message: 'Unauthorized' }, config.corsOrigin);
                    return;
                }
                const id = decodeURIComponent(patchMatch[1]);
                const body = await readJsonBody(req);
                const updated = store.updateRelease(id, { remark: body.remark, extra: body.extra });
                if (!updated) {
                    sendJson(res, 404, { code: 404, message: 'Release not found' }, config.corsOrigin);
                    return;
                }
                sendJson(res, 200, { code: 0, data: updated }, config.corsOrigin);
                return;
            }
            sendJson(res, 404, { code: 404, message: 'Not Found' }, config.corsOrigin);
        }
        catch (err) {
            const message = err instanceof Error ? err.message : 'Internal Server Error';
            const status = message === 'Invalid JSON body' || message.endsWith('is required') || message.startsWith('Project not found')
                ? 400
                : 500;
            sendJson(res, status, { code: status, message }, config.corsOrigin);
        }
    });
}
