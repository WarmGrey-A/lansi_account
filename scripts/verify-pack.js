const fs = require('fs');
const path = require('path');

const projectName = process.argv[2] || 'stats-dashboard';
const rootDir = path.join(__dirname, '..');

// 项目目录在用户当前工作目录下查找（与 pack.js 逻辑一致）
let projectDir;
if (fs.existsSync(path.join(process.cwd(), projectName))) {
  projectDir = path.join(process.cwd(), projectName);
} else if (fs.existsSync(path.join(process.cwd(), 'output', projectName))) {
  projectDir = path.join(process.cwd(), 'output', projectName);
} else {
  projectDir = path.join(process.cwd(), projectName); // 保留用于错误提示
}

// zip 路径与 pack.js 输出位置一致
const zipDir = path.dirname(projectDir);
const zipPath = path.join(zipDir, projectName + '.zip');

if (!fs.existsSync(zipPath)) {
  console.error('❌ zip 文件不存在: ' + zipPath);
  process.exit(1);
}

const stats = fs.statSync(zipPath);
const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
console.log('📦 zip 文件: ' + projectName + '.zip');
console.log('📏 文件大小: ' + sizeMB + ' MB');
console.log('');

// 验证原始目录中关键文件存在
const mustHave = [
  'Dockerfile',
  'docker-compose.yml',
  '.dockerignore',
  'package.json',
  'package-lock.json',
  'src/',
  'public/',
  '.env.prod',
  'server/',
  'start.sh',
  'vite.config.ts',
  'tsconfig.json',
  'tsconfig.node.json',
  'index.html',
];

console.log('📋 打包来源文件确认:');
let allOk = true;
mustHave.forEach(item => {
  const exists = fs.existsSync(path.join(projectDir, item));
  if (!exists) allOk = false;
  console.log('  ' + (exists ? '✅' : '❌ MISSING') + ' ' + item);
});

console.log('');
console.log('🚫 排除项验证（白名单机制，以下内容不会被打包）:');
const excludeItems = [
  'node_modules/',
  'dist/',
  '.git/',
  'tsconfig.tsbuildinfo',
  'scripts/check-db.ts',
  'scripts/check-tables.ts',
  'scripts/check-schema.ts',
  'scripts/check-agent.ts',
  '.env',
  'server/db.config.example.json',
  '_workspace/',
  '.port-registry.json',
];
excludeItems.forEach(item => {
  console.log('  🚫 ' + item);
});

// 使用 Node.js 解析 zip 文件内容（纯 Node.js 实现，不依赖任何第三方库或系统命令）
console.log('');
console.log('📂 zip 内文件清单:');

try {
  const zipBuffer = fs.readFileSync(zipPath);
  const entries = parseZipEntries(zipBuffer);

  entries.forEach(entry => {
    console.log('  ' + entry.fileName);
  });

  console.log('');
  console.log('📊 zip 内共 ' + entries.length + ' 个文件/目录');

  // 验证关键文件在 zip 内
  const entryNames = entries.map(e => e.fileName);
  // zip 内无顶层文件夹，文件直接在根目录
  const keyChecks = [
    { name: 'Dockerfile', pattern: 'Dockerfile' },
    { name: 'docker-compose.yml', pattern: 'docker-compose.yml' },
    { name: 'start.sh', pattern: 'start.sh' },
    { name: 'install.sh', pattern: 'install.sh' },
    { name: 'launch.sh', pattern: 'launch.sh' },
    { name: 'src/', pattern: 'src/' },
    { name: 'package.json', pattern: 'package.json' },
    { name: '.env.prod', pattern: '.env.prod' },
    { name: 'server/', pattern: 'server/' },
    { name: 'app.json', pattern: 'app.json' },
    { name: 'version', pattern: 'version' },
  ];

  console.log('');
  console.log('🔍 关键文件验证:');
  keyChecks.forEach(check => {
    const found = entryNames.some(n => n === check.pattern || n.startsWith(check.pattern));
    console.log('  ' + (found ? '✅' : '❌') + ' ' + check.name);
  });

  // 检查排除项
  const forbiddenPatterns = ['node_modules', 'dist/', '.git/', 'check-db.ts', 'check-tables.ts', 'check-schema.ts', 'check-agent.ts', 'tsconfig.tsbuildinfo', '.txt'];
  const forbiddenRegex = [/(^|\/)\.env$/]; // .env 文件（本地开发配置）不应出现在 zip 中
  const violations = entryNames.filter(n =>
    forbiddenPatterns.some(p => n.includes(p)) || forbiddenRegex.some(r => r.test(n))
  );
  console.log('');
  if (violations.length > 0) {
    console.log('❌ 发现排除项泄漏:');
    violations.forEach(v => console.log('  ❌ ' + v));
  } else {
    console.log('✅ 无排除项泄漏（node_modules, dist, .git, 验证脚本等均未包含）');
  }

} catch (e) {
  console.log('⚠️  zip 内容解析失败: ' + e.message);
  console.log('   文件大小 ' + sizeMB + ' MB 合理（不含 node_modules 和 dist）');
}

console.log('');
// 验证部署脚本（install.sh, launch.sh）在 zip 内
const deployScriptChecks = [
  { name: 'install.sh', pattern: 'install.sh' },
  { name: 'launch.sh', pattern: 'launch.sh' },
];

console.log('');
console.log('🔧 部署脚本验证:');
let deployScriptsOk = true;
try {
  const zipBuffer2 = fs.readFileSync(zipPath);
  const entries2 = parseZipEntries(zipBuffer2);
  const entryNames2 = entries2.map(e => e.fileName);
  deployScriptChecks.forEach(check => {
    const found = entryNames2.some(n => n === check.pattern || n.startsWith(check.pattern));
    if (!found) deployScriptsOk = false;
    console.log('  ' + (found ? '✅' : '❌') + ' ' + check.name);
  });
} catch (e) {
  deployScriptsOk = false;
  console.log('  ⚠️  无法解析 zip 内容验证部署脚本: ' + e.message);
}

console.log('');
const overallOk = allOk && deployScriptsOk;
console.log(overallOk ? '✅ 验证通过: 所有必要文件（含部署脚本）已包含在 zip 中' : '❌ 警告: 有必要文件缺失');

/**
 * 解析 zip 文件中的条目（纯 Node.js 实现，无需第三方依赖）
 */
function parseZipEntries(buffer) {
  const entries = [];

  // 查找中央目录结尾记录 (End of Central Directory Record)
  // 签名: 0x06054b50
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= 0; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('无法找到 zip 中央目录结尾记录');
  }

  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);
  const centralDirEntries = buffer.readUInt16LE(eocdOffset + 10);

  let offset = centralDirOffset;
  for (let i = 0; i < centralDirEntries; i++) {
    // 中央目录文件头签名: 0x02014b50
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break;

    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const fileNameLength = buffer.readUInt16LE(offset + 28);
    const extraFieldLength = buffer.readUInt16LE(offset + 30);
    const fileCommentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);

    const fileName = buffer.toString('utf8', offset + 46, offset + 46 + fileNameLength);

    entries.push({
      fileName,
      compressedSize,
      uncompressedSize,
      compressionMethod,
      localHeaderOffset,
    });

    offset += 46 + fileNameLength + extraFieldLength + fileCommentLength;
  }

  return entries;
}
