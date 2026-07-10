const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

const projectName = process.argv[2] || 'stats-dashboard';
const rootDir = path.join(__dirname, '..');

// 项目目录在用户当前工作目录下查找（不再从 skill 的 output/ 目录查找）
// 优先从 cwd 查找，回退到 skill 的 output/ 目录（兼容旧项目）
let projectDir;
if (fs.existsSync(path.join(process.cwd(), projectName))) {
  projectDir = path.join(process.cwd(), projectName);
} else if (fs.existsSync(path.join(process.cwd(), 'output', projectName))) {
  // 兼容旧项目仍在 output/ 目录下的情况
  projectDir = path.join(process.cwd(), 'output', projectName);
} else {
  console.error('❌ 项目目录不存在: ' + path.join(process.cwd(), projectName));
  console.error('   也未在 ' + path.join(process.cwd(), 'output', projectName) + ' 找到');
  console.error('   请在项目所在目录（或其父目录）执行打包命令');
  process.exit(1);
}

// zip 输出到项目目录的同级（与项目目录平级）
const zipOutputDir = path.dirname(projectDir);

// 必须包含的文件和目录（相对于项目根目录）
const includeList = [
  'Dockerfile',
  'docker-compose.yml',
  '.dockerignore',
  'package.json',
  'package-lock.json',
  'index.html',
  'vite.config.ts',
  'tsconfig.json',
  'tsconfig.node.json',
  '.env.prod',
  'start.sh',
  'src',
  'public',
  'server',
];

// 部署脚本位于 skill 的 scripts/ 目录下（固定路径，不随项目目录变化）
const deployScriptsDir = path.join(rootDir, 'scripts');
const deployScripts = ['install.sh', 'launch.sh'];

// 过滤出实际存在的文件/目录（产品项目目录内）
const existingItems = includeList.filter(item => {
  const fullPath = path.join(projectDir, item);
  return fs.existsSync(fullPath);
});

const missingItems = includeList.filter(item => {
  const fullPath = path.join(projectDir, item);
  return !fs.existsSync(fullPath);
});

// 过滤出实际存在的部署脚本（工作区 scripts/ 目录内）
const existingDeployScripts = deployScripts.filter(script => {
  return fs.existsSync(path.join(deployScriptsDir, script));
});

const missingDeployScripts = deployScripts.filter(script => {
  return !fs.existsSync(path.join(deployScriptsDir, script));
});

console.log('📦 打包项目: ' + projectName);
console.log('');
console.log('📋 包含文件/目录（产品项目内）:');
existingItems.forEach(item => console.log('   ✓ ' + item));

if (missingItems.length > 0) {
  console.log('');
  console.log('⚠️  缺失（非必须）:');
  missingItems.forEach(item => console.log('   - ' + item));
}

console.log('');
console.log('📋 部署脚本（从 scripts/ 目录注入）:');
existingDeployScripts.forEach(script => console.log('   ✓ ' + script + ' → (zip根目录)/' + script));

if (missingDeployScripts.length > 0) {
  console.log('');
  console.log('⚠️  部署脚本缺失:');
  missingDeployScripts.forEach(script => console.log('   - ' + script));
}

// zip 输出路径 — 放在项目目录的同级
const zipPath = path.join(zipOutputDir, projectName + '.zip');
if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

// 创建输出流
const output = fs.createWriteStream(zipPath);
const archive = archiver('zip', {
  zlib: { level: 9 } // 最高压缩级别
});

output.on('close', function () {
  const sizeMB = (archive.pointer() / 1024 / 1024).toFixed(2);
  console.log('');
  console.log('✅ 打包完成: ' + zipPath + ' (' + sizeMB + ' MB)');
});

archive.on('error', function (err) {
  console.error('❌ 打包失败: ' + err.message);
  process.exit(1);
});

archive.on('warning', function (err) {
  if (err.code === 'ENOENT') {
    console.warn('⚠️  警告: ' + err.message);
  } else {
    throw err;
  }
});

archive.pipe(output);

// 生成打包时间戳，格式 YYYY.MM.DD.HHMM，供 version 文件和 app.json 的 appVersion 字段使用
function generateVersionString() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return yyyy + '.' + mm + '.' + dd + '.' + hh + min;
}

// 生成 app.json 应用元数据（从 package.json 的 fde 字段读取，无 fde 时全空兼容）
function generateAppJson(projectDir, appVersion) {
  const pkgJsonPath = path.join(projectDir, 'package.json');
  let fde = {};
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
    fde = pkg.fde || {};
  } catch (e) {
    console.warn('⚠️  读取 package.json fde 字段失败，app.json 将使用空值');
  }
  const appKey = fde.appKey || '';
  return {
    appKey: appKey,
    appName: fde.appName || '',
    appVersion: appVersion,
    frontUrl: appKey ? '/' + appKey : '',
    iconUrl: appKey ? '/' + appKey + '/icon.svg' : '',
    description: fde.appDescription || '',
  };
}

// 必须排除的目录和文件模式（即使父目录被包含，这些也不会被打入 zip）
// 匹配 entry.name（archiver 中 entry.name 是 zip 内的相对路径，如 "node_modules" 或 "node_modules/xxx"）
const excludePatterns = [
  /(^|[\/\\])node_modules([\/\\]|$)/, // 排除所有 node_modules 目录及其内容
  /(^|[\/\\])dist([\/\\]|$)/,         // 排除所有 dist 目录及其内容
  /(^|[\/\\])\.git([\/\\]|$)/,        // 排除 .git 目录
  /\.DS_Store$/,                       // 排除 macOS 系统文件
  /tsconfig\.tsbuildinfo$/,            // 排除 TypeScript 增量编译缓存
  /scripts[\/\\]check-.*\.ts$/,        // 排除 AI 验证脚本
  /scripts[\/\\].*\.txt$/,             // 排除 scripts 下的 .txt 输出文件
  /\.example\.(json|yml)$/,            // 排除示例文件 (.example.json, .example.yml)
  /\.env\.example$/,                   // 排除 .env.example
  /(^|[\/\\])\.env$/,                  // 排除 .env（本地开发配置，不打入生产包）
  /(^|[\/\\])_workspace([\/\\]|$)/,    // 排除 _workspace 中间产物目录
  /\.port-registry\.json$/,           // 排除端口注册表（工作区级配置，不属于项目）
];

// 需要做 CRLF → LF 转换的文件扩展名（shell 脚本在 Linux 上运行，必须使用 LF 换行符）
const lineEndingFixExts = ['.sh'];

// 将文件内容中的 CRLF (\r\n) 转换为 LF (\n)，确保 shell 脚本在 Linux 上可正常执行
function fixLineEndings(buffer) {
  const content = buffer.toString('utf8');
  const fixed = content.replace(/\r\n/g, '\n');
  return Buffer.from(fixed, 'utf8');
}

// 逐个添加文件/目录到 zip，文件直接放在 zip 根目录（无顶层文件夹）
// 部署方使用 unzip -d <appKey> 解压，appKey 即为项目根目录
existingItems.forEach(item => {
  const fullPath = path.join(projectDir, item);
  const stats = fs.statSync(fullPath);

  if (stats.isDirectory()) {
    // 添加目录，直接放在 zip 根目录，同时排除不需要的文件
    archive.directory(fullPath, item, function (entry) {
      // entry.name 是 zip 内的相对路径
      const entryName = entry.name || '';
      for (const pattern of excludePatterns) {
        if (pattern.test(entryName)) {
          return false; // 排除该条目及其所有子条目
        }
      }
      return entry; // 包含
    });
  } else {
    // 添加文件 — 对 .sh 文件自动做 CRLF→LF 转换，确保 Linux 上可正常执行
    const ext = path.extname(item).toLowerCase();
    if (lineEndingFixExts.includes(ext)) {
      const raw = fs.readFileSync(fullPath);
      const fixed = fixLineEndings(raw);
      archive.append(fixed, { name: item, mode: 0o755 });
      const changed = raw.length !== fixed.length;
      console.log('   🔧 CRLF→LF: ' + item + (changed ? ' (已转换)' : ''));
    } else {
      archive.file(fullPath, { name: item });
    }
  }
});

// 添加部署脚本（从工作区 scripts/ 目录注入到 zip 包根目录）
// 自动将 CRLF 转换为 LF，避免 Linux 上出现 "/usr/bin/env: bash\r: 没有那个文件或目录" 错误
existingDeployScripts.forEach(script => {
  const fullPath = path.join(deployScriptsDir, script);
  const raw = fs.readFileSync(fullPath);
  const fixed = fixLineEndings(raw);
  archive.append(fixed, { name: script, mode: 0o755 });
  const changed = raw.length !== fixed.length;
  console.log('   📎 注入部署脚本: ' + script + ' → (zip根目录)/' + script + (changed ? ' (已转换 CRLF→LF)' : ''));
});

// 生成打包时间戳，同时用于 version 文件和 app.json 的 appVersion 字段
const versionString = generateVersionString();

// 注入 version 文件到 zip 包根目录，供 install.sh 版本对比逻辑使用
archive.append(versionString, { name: 'version' });
console.log('   📋 注入版本文件: version → (zip根目录)/version (' + versionString + ')');

// 生成并注入 app.json 应用元数据到 zip 包根目录
const appJson = generateAppJson(projectDir, versionString);
archive.append(JSON.stringify(appJson, null, 2), { name: 'app.json' });
console.log('   📋 注入应用元数据: app.json → (zip根目录)/app.json (appVersion=' + versionString + ')');

archive.finalize();
