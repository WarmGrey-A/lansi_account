#!/usr/bin/env node
/**
 * 端口注册表管理工具
 *
 * 维护用户工作目录下的 .port-registry.json，记录每个项目分配的端口。
 * Phase 2.2 自动选择端口时调用此脚本，避免端口冲突。
 *
 * 用法:
 *   node scripts/port-registry.js alloc <project-name> [box-ip]         # 分配端口
 *   node scripts/port-registry.js release <project-name>                # 释放端口
 *   node scripts/port-registry.js list                                  # 列出所有分配
 *   node scripts/port-registry.js check <port>                          # 检查端口是否已在注册表
 *   node scripts/port-registry.js verify <port> <box-ip> [project-name] # 验证端口在盒子是否可用，不可用时自动返回备用端口
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// 端口注册表写入用户当前工作目录（不再写入 skill 的 output/ 目录）
const REGISTRY_PATH = path.join(process.cwd(), '.port-registry.json');
const PORT_MIN = 33801;
const PORT_MAX = 36800;
const SCAN_RANGE = 100; // 每次扫描前 100 个端口

function loadRegistry() {
  if (!fs.existsSync(REGISTRY_PATH)) {
    return { ports: {} };
  }
  try {
    return JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));
  } catch {
    return { ports: {} };
  }
}

function saveRegistry(registry) {
  const dir = path.dirname(REGISTRY_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(REGISTRY_PATH, JSON.stringify(registry, null, 2) + '\n');
}

function getUsedPorts(registry, excludeProject) {
  const used = new Set();
  for (const [project, port] of Object.entries(registry.ports)) {
    if (project !== excludeProject) {
      used.add(port);
    }
  }
  return used;
}

function scanBoxPorts(boxIp) {
  // 扫描盒子上实际占用的端口：Docker 容器端口 + 宿主机系统进程端口
  const used = new Set();

  // 1. 扫描 Docker 容器映射端口
  try {
    const dockerOutput = execSync(
      `sshpass -p 'Cube2507@luoge' ssh -o StrictHostKeyChecking=no -o ConnectTimeout=5 cube@${boxIp} ` +
      `"docker ps --format '{{.Ports}}' | grep -oP '0\\.0\\.0\\.0:\\K\\d+' | sort -n"`,
      { encoding: 'utf-8', timeout: 15000 }
    );
    for (const line of dockerOutput.trim().split('\n')) {
      const port = parseInt(line.trim(), 10);
      if (!isNaN(port)) used.add(port);
    }
  } catch {
    console.warn('[port-registry] ⚠️ 无法 SSH 扫描盒子 Docker 端口，仅依赖本地注册表');
  }

  // 2. 扫描宿主机系统进程占用的端口（ss/netstat，捕获非 Docker 进程）
  try {
    const ssOutput = execSync(
      `sshpass -p 'Cube2507@luoge' ssh -o StrictHostKeyChecking=no -o ConnectTimeout=5 cube@${boxIp} ` +
      `"ss -tlnH 2>/dev/null | grep -oP '(?:0\\.0\\.0\\.0|\\*|::):\\K\\d+' | sort -n"`,
      { encoding: 'utf-8', timeout: 15000 }
    );
    for (const line of ssOutput.trim().split('\n')) {
      const port = parseInt(line.trim(), 10);
      if (!isNaN(port)) used.add(port);
    }
  } catch {
    // ss 命令不可用时尝试 netstat
    try {
      const netstatOutput = execSync(
        `sshpass -p 'Cube2507@luoge' ssh -o StrictHostKeyChecking=no -o ConnectTimeout=5 cube@${boxIp} ` +
        `"netstat -tlnp 2>/dev/null | grep -oP '(?:0\\.0\\.0\\.0|::):\\K\\d+' | sort -n"`,
        { encoding: 'utf-8', timeout: 15000 }
      );
      for (const line of netstatOutput.trim().split('\n')) {
        const port = parseInt(line.trim(), 10);
        if (!isNaN(port)) used.add(port);
      }
    } catch {
      // 两个命令都不可用，仅依赖 Docker 扫描结果
    }
  }

  return used;
}

function alloc(projectName, boxIp) {
  const registry = loadRegistry();

  // 收集盒子实际占用的端口（每次都扫描，确保实时性）
  const boxUsed = boxIp ? scanBoxPorts(boxIp) : new Set();

  // 如果项目已分配过端口，验证该端口在盒子上是否仍可用
  if (registry.ports[projectName]) {
    const existingPort = registry.ports[projectName];
    if (boxUsed.has(existingPort)) {
      console.warn(`[port-registry] ⚠️ 项目 ${projectName} 原有端口 ${existingPort} 已被占用，重新分配`);
      // 端口已被占用，删除旧记录，走重新分配逻辑
      delete registry.ports[projectName];
    } else {
      console.log(existingPort);
      return existingPort;
    }
  }

  // 收集所有已占用的端口：本地注册表 + 盒子实际占用
  const localUsed = getUsedPorts(registry, projectName);
  const allUsed = new Set([...localUsed, ...boxUsed]);

  // 在范围内寻找可用端口
  let allocated = null;
  for (let port = PORT_MIN; port < PORT_MIN + SCAN_RANGE; port++) {
    if (!allUsed.has(port)) {
      allocated = port;
      break;
    }
  }

  // 如果前 100 个都被占用，扩大搜索范围
  if (!allocated) {
    for (let port = PORT_MIN + SCAN_RANGE; port <= PORT_MAX; port++) {
      if (!allUsed.has(port)) {
        allocated = port;
        break;
      }
    }
  }

  if (!allocated) {
    console.error(`[port-registry] ❌ 端口范围 ${PORT_MIN}-${PORT_MAX} 已满，无法分配`);
    process.exit(1);
  }

  registry.ports[projectName] = allocated;
  saveRegistry(registry);
  console.log(allocated);
  return allocated;
}

function release(projectName) {
  const registry = loadRegistry();
  if (registry.ports[projectName]) {
    const port = registry.ports[projectName];
    delete registry.ports[projectName];
    saveRegistry(registry);
    console.log(`[port-registry] 已释放: ${projectName} → 端口 ${port}`);
  } else {
    console.log(`[port-registry] ${projectName} 未在注册表中`);
  }
}

function list() {
  const registry = loadRegistry();
  const entries = Object.entries(registry.ports);
  if (entries.length === 0) {
    console.log('[port-registry] 无已分配端口');
    return;
  }
  console.log('项目\t\t端口');
  console.log('----\t\t----');
  for (const [project, port] of entries.sort((a, b) => a[1] - b[1])) {
    console.log(`${project}\t\t${port}`);
  }
}

function check(port) {
  const registry = loadRegistry();
  const portNum = parseInt(port, 10);
  for (const [project, p] of Object.entries(registry.ports)) {
    if (p === portNum) {
      console.log(`true\t${project}`);
      return;
    }
  }
  console.log('false');
}

/**
 * verify: 检查端口在盒子上是否真实可用
 * 如果不可用，自动寻找备用端口并输出到 stdout
 * 输出格式: "ok" 或 "CONFLICT <occupied_by> <suggested_port>"
 */
function verify(port, boxIp, projectName) {
  const portNum = parseInt(port, 10);
  if (isNaN(portNum)) {
    console.error('[port-registry] ❌ 无效端口号');
    process.exit(1);
  }

  const boxUsed = boxIp ? scanBoxPorts(boxIp) : new Set();

  if (!boxUsed.has(portNum)) {
    console.log('ok');
    return;
  }

  // 端口被占用，寻找谁占用的
  let occupier = 'unknown';
  try {
    const dockerOutput = execSync(
      `sshpass -p 'Cube2507@luoge' ssh -o StrictHostKeyChecking=no -o ConnectTimeout=5 cube@${boxIp} ` +
      `"docker ps --format '{{.Names}}: {{.Ports}}' 2>/dev/null | grep '0\\.0\\.0\\.0:${portNum}' || true"`,
      { encoding: 'utf-8', timeout: 10000 }
    ).trim();
    if (dockerOutput) {
      occupier = `docker: ${dockerOutput.split(':')[0]}`;
    } else {
      // 非 Docker 进程占用
      const pidOutput = execSync(
        `sshpass -p 'Cube2507@luoge' ssh -o StrictHostKeyChecking=no -o ConnectTimeout=5 cube@${boxIp} ` +
        `"ss -tlnp 2>/dev/null | grep ':${portNum}\\b' || true"`,
        { encoding: 'utf-8', timeout: 10000 }
      ).trim();
      occupier = pidOutput ? `host process: ${pidOutput}` : 'unknown';
    }
  } catch {
    occupier = 'unknown (scan failed)';
  }

  // 寻找备用端口
  const registry = loadRegistry();
  const localUsed = getUsedPorts(registry, projectName || '');
  const allUsed = new Set([...localUsed, ...boxUsed]);

  let suggested = null;
  for (let p = PORT_MIN; p <= PORT_MAX; p++) {
    if (!allUsed.has(p)) {
      suggested = p;
      break;
    }
  }

  if (!suggested) {
    console.log(`CONFLICT ${occupier} NONE`);
    process.exit(1);
  }

  console.log(`CONFLICT ${occupier} ${suggested}`);
}

// CLI 入口
const [cmd, ...args] = process.argv.slice(2);
switch (cmd) {
  case 'alloc':
    if (!args[0]) { console.error('用法: port-registry.js alloc <project-name> [box-ip]'); process.exit(1); }
    alloc(args[0], args[1] || null);
    break;
  case 'release':
    if (!args[0]) { console.error('用法: port-registry.js release <project-name>'); process.exit(1); }
    release(args[0]);
    break;
  case 'list':
    list();
    break;
  case 'check':
    if (!args[0]) { console.error('用法: port-registry.js check <port>'); process.exit(1); }
    check(args[0]);
    break;
  case 'verify':
    if (!args[0] || !args[1]) {
      console.error('用法: port-registry.js verify <port> <box-ip> [project-name]');
      process.exit(1);
    }
    verify(args[0], args[1], args[2] || null);
    break;
  default:
    console.error('用法: port-registry.js <alloc|release|list|check|verify> [args]');
    process.exit(1);
}
