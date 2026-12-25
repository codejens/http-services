"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildAutoSegments = buildAutoSegments;
exports.isAllowedMp3File = isAllowedMp3File;
exports.hasValidMp3Header = hasValidMp3Header;
const fs_1 = __importDefault(require("fs"));
function buildAutoSegments(wordLines, durationSec) {
    const words = wordLines
        .map((w) => w.trim())
        .filter(Boolean);
    if (words.length === 0)
        return [];
    const safeDuration = Math.max(durationSec, words.length * 4);
    const step = safeDuration / words.length;
    return words.map((text, idx) => ({
        index: idx + 1,
        startSec: Math.round(idx * step * 10) / 10,
        endSec: Math.round((idx + 1) * step * 10) / 10,
        text,
    }));
}
function isAllowedMp3File(filename, mimeType) {
    const lowerName = filename.toLowerCase();
    const validExt = lowerName.endsWith('.mp3');
    const validMime = !mimeType ||
        mimeType === 'audio/mpeg' ||
        mimeType === 'audio/mp3' ||
        mimeType === 'application/octet-stream';
    return validExt && validMime;
}
function hasValidMp3Header(filePath) {
    let fd = null;
    try {
        fd = fs_1.default.openSync(filePath, 'r');
        const buf = Buffer.alloc(4);
        const bytesRead = fs_1.default.readSync(fd, buf, 0, 4, 0);
        if (bytesRead < 3)
            return false;
        const isId3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
        const isMpegSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
        return isId3 || isMpegSync;
    }
    catch {
        return false;
    }
    finally {
        if (fd !== null)
            fs_1.default.closeSync(fd);
    }
}
