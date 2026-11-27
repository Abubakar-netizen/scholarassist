const fs = require('fs');
const path = require('path');
const source = process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'scholarassist.db');
const targetDir = path.join(__dirname, '..', 'data', 'backups');
fs.mkdirSync(targetDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.join(targetDir, `scholarassist-${stamp}.db`);
fs.copyFileSync(source, target);
console.log(`Database backup created: ${target}`);
