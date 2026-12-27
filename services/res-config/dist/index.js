"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config_1 = require("./config");
const server_1 = require("./server");
const store_1 = require("./store");
const config = (0, config_1.loadConfig)();
const store = new store_1.JsonFileStore(config.dataFile);
const server = (0, server_1.createServer)(store, config);
server.listen(config.port, config.host, () => {
    console.log(`[res-config-server] Listening on http://${config.host}:${config.port}`);
    console.log(`[res-config-server] Admin UI: http://localhost:${config.port}/`);
    console.log(`[res-config-server] Data file: ${config.dataFile}`);
    if (config.isDefaultToken) {
        console.warn('[res-config-server] WARNING: Using default ADMIN_TOKEN ("dev-admin-token"). Set ADMIN_TOKEN in production!');
    }
});
function shutdown(signal) {
    console.log(`[res-config-server] Received ${signal}, shutting down...`);
    server.close(() => {
        process.exit(0);
    });
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
