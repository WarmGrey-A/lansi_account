#!/usr/bin/env node

/**
 * 快速打包脚本 — 生成部署 zip
 * 用法: node scripts/quick-pack.mjs
 */

import { createWriteStream, readFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { create } from 'archiver';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectDir = join(__dirname, '..');
const pkg = JSON.parse(readFileSync(join(projectDir, 'package.json'), 'utf8'));

const appKey = pkg.fde?.appKey || pkg.name;
const appName = pkg.fde?.appName || appKey;
const appDescription = pkg.fde?.appDescription || '';

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const version = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}.${pad(now.getHours())}${pad(now.getMinutes())}`;

// Create dist directory if needed
const distDir = join(projectDir, 'dist_pack');
if (!existsSync(distDir)) mkdirSync(distDir, { recursive: true });

const zipPath = join(distDir, `${appKey}.zip`);
const output = createWriteStream(zipPath);
const archive = create('zip', { zlib: { level: 9 } });

output.on('close', () => {
  console.log(`\n✅ 打包完成: ${zipPath}`);
  console.log(`   大小: ${(archive.pointer() / 1024 / 1024).toFixed(2)} MB`);
  console.log(`   版本: ${version}`);
});

archive.pipe(output);

// Add app.json
const appJson = {
  appKey,
  appName,
  appVersion: version,
  frontUrl: `/${appKey}`,
  iconUrl: `/${appKey}/icon.svg`,
  description: appDescription,
};
archive.append(JSON.stringify(appJson, null, 2), { name: 'app.json' });

// Add version file
archive.append(version, { name: 'version' });

// Add .env.prod
const envProdPath = join(projectDir, '.env.prod');
if (existsSync(envProdPath)) {
  archive.file(envProdPath, { name: '.env.prod' });
}

// Add key files and directories
const includePaths = [
  'server', 'dist', 'Dockerfile', 'docker-compose.yml',
  'package.json', 'start.sh', '.dockerignore', 'public'
];

for (const p of includePaths) {
  const fullPath = join(projectDir, p);
  if (existsSync(fullPath)) {
    if (p === 'server') {
      // Server dir: exclude node_modules
      archive.directory(fullPath, 'server', (entry) => {
        return !entry.name.includes('node_modules');
      });
    } else {
      archive.file(fullPath, { name: p });
    }
  }
}

archive.finalize();
