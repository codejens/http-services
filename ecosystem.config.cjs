const fs = require('fs')
const path = require('path')

const servicesDir = path.join(__dirname, 'services')
const apps = []

if (fs.existsSync(servicesDir)) {
  for (const entry of fs.readdirSync(servicesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue
    const cfgPath = path.join(servicesDir, entry.name, 'ecosystem.config.cjs')
    if (!fs.existsSync(cfgPath)) continue
    const cfg = require(cfgPath)
    if (Array.isArray(cfg.apps)) {
      apps.push(...cfg.apps)
    }
  }
}

module.exports = { apps }
