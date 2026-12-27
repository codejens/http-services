"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.JsonFileStore = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
function trimTrailingSlashes(url) {
    return url.trim().replace(/\/+$/, '');
}
function trimLeadingSlashes(filePath) {
    return filePath.trim().replace(/^\/+/, '');
}
function emptyDb() {
    return {
        schemaVersion: 1,
        projects: [],
        releases: [],
    };
}
class JsonFileStore {
    constructor(dataFile) {
        this.dataFile = node_path_1.default.resolve(dataFile);
        this.db = this.load();
    }
    load() {
        if (!node_fs_1.default.existsSync(this.dataFile)) {
            const init = emptyDb();
            this.writeAtomic(init);
            return init;
        }
        const raw = node_fs_1.default.readFileSync(this.dataFile, 'utf8');
        if (!raw.trim()) {
            const init = emptyDb();
            this.writeAtomic(init);
            return init;
        }
        const parsed = JSON.parse(raw);
        return {
            schemaVersion: 1,
            projects: Array.isArray(parsed.projects) ? parsed.projects : [],
            releases: Array.isArray(parsed.releases) ? parsed.releases : [],
        };
    }
    writeAtomic(data) {
        const dir = node_path_1.default.dirname(this.dataFile);
        if (!node_fs_1.default.existsSync(dir)) {
            node_fs_1.default.mkdirSync(dir, { recursive: true });
        }
        const tmpFile = `${this.dataFile}.tmp.${process.pid}`;
        node_fs_1.default.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
        node_fs_1.default.renameSync(tmpFile, this.dataFile);
    }
    save() {
        this.writeAtomic(this.db);
    }
    listProjects() {
        return this.db.projects.slice().sort((a, b) => a.appId.localeCompare(b.appId));
    }
    getProject(appId) {
        return this.db.projects.find((p) => p.appId === appId);
    }
    getProjectByPublishToken(token) {
        if (!token)
            return undefined;
        return this.db.projects.find((p) => p.publishToken === token);
    }
    upsertProject(input) {
        const appId = input.appId.trim();
        const name = input.name.trim();
        const defaultCdnUrl = trimTrailingSlashes(input.defaultCdnUrl);
        if (!appId)
            throw new Error('appId is required');
        if (!name)
            throw new Error('name is required');
        if (!defaultCdnUrl)
            throw new Error('defaultCdnUrl is required');
        const now = new Date().toISOString();
        const existing = this.getProject(appId);
        if (existing) {
            existing.name = name;
            existing.defaultCdnUrl = defaultCdnUrl;
            if (input.rcloneRemote !== undefined) {
                const rc = input.rcloneRemote.trim();
                existing.rcloneRemote = rc || undefined;
            }
            if (input.publishToken && input.publishToken.trim()) {
                existing.publishToken = input.publishToken.trim();
            }
            existing.updatedAt = now;
            this.save();
            return existing;
        }
        const created = {
            appId,
            name,
            defaultCdnUrl,
            rcloneRemote: input.rcloneRemote?.trim() || undefined,
            publishToken: input.publishToken?.trim() || node_crypto_1.default.randomBytes(16).toString('hex'),
            createdAt: now,
            updatedAt: now,
        };
        this.db.projects.push(created);
        this.save();
        return created;
    }
    deleteProject(appId) {
        const idx = this.db.projects.findIndex((p) => p.appId === appId);
        if (idx === -1)
            return false;
        this.db.projects.splice(idx, 1);
        this.db.releases = this.db.releases.filter((r) => r.appId !== appId);
        this.save();
        return true;
    }
    listReleases(filter = {}) {
        return this.db.releases
            .filter((r) => {
            if (filter.appId && r.appId !== filter.appId)
                return false;
            if (filter.env && r.env !== filter.env)
                return false;
            if (filter.platform && r.platform !== filter.platform)
                return false;
            if (filter.activeOnly && !r.isActive)
                return false;
            return true;
        })
            .slice()
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    getRelease(id) {
        return this.db.releases.find((r) => r.id === id);
    }
    createRelease(input, activate = true) {
        const appId = input.appId.trim();
        const project = this.getProject(appId);
        if (!project) {
            throw new Error(`Project not found: ${appId}`);
        }
        const resVersion = input.resVersion.trim();
        const manifestFile = trimLeadingSlashes(input.manifestFile);
        if (!resVersion)
            throw new Error('resVersion is required');
        if (!manifestFile)
            throw new Error('manifestFile is required');
        const env = (input.env || 'prod').trim() || 'prod';
        const platform = (input.platform || 'all').trim() || 'all';
        const appVersion = (input.appVersion || '*').trim() || '*';
        const now = new Date().toISOString();
        const id = `rel_${Date.now()}_${node_crypto_1.default.randomBytes(4).toString('hex')}`;
        if (activate) {
            for (const r of this.db.releases) {
                if (r.appId === appId
                    && r.env === env
                    && r.platform === platform
                    && r.appVersion === appVersion
                    && r.isActive) {
                    r.isActive = false;
                }
            }
        }
        const release = {
            id,
            appId,
            env,
            platform,
            appVersion,
            resVersion,
            manifestFile,
            cdnUrl: input.cdnUrl ? trimTrailingSlashes(input.cdnUrl) : undefined,
            fileCount: typeof input.fileCount === 'number' ? input.fileCount : undefined,
            totalBytes: typeof input.totalBytes === 'number' ? input.totalBytes : undefined,
            remark: input.remark?.trim() || undefined,
            extra: input.extra && typeof input.extra === 'object' ? input.extra : undefined,
            isActive: activate,
            createdAt: now,
            activatedAt: activate ? now : undefined,
        };
        this.db.releases.push(release);
        this.save();
        return release;
    }
    activateRelease(id) {
        const target = this.getRelease(id);
        if (!target)
            return undefined;
        const now = new Date().toISOString();
        for (const r of this.db.releases) {
            if (r.appId === target.appId
                && r.env === target.env
                && r.platform === target.platform
                && r.appVersion === target.appVersion
                && r.id !== target.id
                && r.isActive) {
                r.isActive = false;
            }
        }
        target.isActive = true;
        target.activatedAt = now;
        this.save();
        return target;
    }
    updateRelease(id, patch) {
        const target = this.getRelease(id);
        if (!target)
            return undefined;
        if (patch.remark !== undefined) {
            target.remark = patch.remark.trim() || undefined;
        }
        if (patch.extra !== undefined) {
            target.extra = patch.extra;
        }
        this.save();
        return target;
    }
    resolveClientConfig(appId, env = 'prod', platform = 'all', appVersion = '*') {
        const project = this.getProject(appId);
        if (!project)
            return null;
        const candidates = [
            { platform, appVersion },
            { platform: 'all', appVersion },
            { platform, appVersion: '*' },
            { platform: 'all', appVersion: '*' },
        ];
        const seen = new Set();
        for (const slot of candidates) {
            const key = `${slot.platform}::${slot.appVersion}`;
            if (seen.has(key))
                continue;
            seen.add(key);
            const matched = this.db.releases.find((r) => r.appId === appId
                && r.env === env
                && r.platform === slot.platform
                && r.appVersion === slot.appVersion
                && r.isActive);
            if (matched) {
                const cdnUrl = matched.cdnUrl || project.defaultCdnUrl;
                return {
                    appId,
                    env,
                    platform,
                    appVersion,
                    matchedSlot: {
                        platform: matched.platform,
                        appVersion: matched.appVersion,
                    },
                    resVersion: matched.resVersion,
                    cdnUrl,
                    manifestFile: matched.manifestFile,
                    manifestUrl: `${cdnUrl}/${matched.manifestFile}`,
                    extra: matched.extra || {},
                    updatedAt: matched.activatedAt || matched.createdAt,
                };
            }
        }
        return null;
    }
}
exports.JsonFileStore = JsonFileStore;
