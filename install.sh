#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

log() { echo -e "$(date '+%Y-%m-%d %H:%M:%S') [INFO] $1"; }
error() { echo -e "$(date '+%Y-%m-%d %H:%M:%S') [ERROR] $1" >&2; }

APP_NAME="order-ledger"
NETWORK_NAME="cube-network"
log "开始安装应用: $APP_NAME"

HOST_PORT=$(grep '^HOST_PORT=' .env.prod 2>/dev/null | head -1 | cut -d= -f2)
HOST_PORT=${HOST_PORT:-30002}
log "使用端口: $HOST_PORT"

# 创建 .env（覆盖，包含 Nacos 配置）
cat > .env << EOF
SERVER_PORT=3000
HOST_PORT=$HOST_PORT
NACOS_SERVER=nacos:8848
NACOS_SERVICE_NAME=order-ledger
NACOS_NAMESPACE=public
NACOS_USERNAME=nacos
NACOS_PASSWORD=nacos
LLM_BASE_URL=cube-llm:11435/v1
LLM_MODEL_CHAT=Qwen3.6-35B-A3B
EOF

# 停止旧容器
log "停止旧容器..."
docker compose down 2>/dev/null || true
docker stop "$APP_NAME" 2>/dev/null || true
docker rm "$APP_NAME" 2>/dev/null || true

# 构建并启动
log "构建Docker镜像..."
docker compose build 2>&1 || {
  error "Docker构建失败"
  exit 1
}

log "启动容器..."
docker compose up -d 2>&1

# 等待服务启动
log "等待服务就绪..."
for i in $(seq 1 20); do
  if docker ps --format '{{.Names}}' | grep -q "^${APP_NAME}$"; then
    STATUS=$(docker inspect "$APP_NAME" --format '{{.State.Status}}' 2>/dev/null)
    if [ "$STATUS" = "running" ]; then
      PORT=$(docker inspect "$APP_NAME" --format '{{(index (index .NetworkSettings.Ports "3000/tcp") 0).HostPort}}' 2>/dev/null)
      log "应用启动成功！端口: $PORT"
      sleep 3
      log "=== 容器日志 ==="
      docker logs "$APP_NAME" 2>&1 | tail -15
      exit 0
    fi
  fi
  sleep 3
done

error "启动超时，检查日志:"
docker logs "$APP_NAME" 2>&1 | tail -30 || true
exit 1
