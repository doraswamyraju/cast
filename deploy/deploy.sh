#!/usr/bin/env bash
set -euo pipefail

echo "==> Pulling latest code from GitHub..."
git pull --ff-only origin main

echo "==> Installing dependencies (including devDependencies for build)..."
npm ci --include=dev

echo "==> Building web frontend & API (includes Prisma generate)..."
npm run build

echo "==> Loading environment variables from .env..."
if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
else
  echo "WARNING: .env file not found. Copy .env.example to .env and configure it."
fi

if [ -n "${DATABASE_URL:-}" ]; then
  echo "==> Syncing PostgreSQL schema..."
  npm run db:push
fi

echo "==> Reloading PM2 process (jci-cast)..."
if pm2 describe jci-cast >/dev/null 2>&1; then
  pm2 reload ecosystem.config.cjs --update-env
else
  pm2 start ecosystem.config.cjs
fi

pm2 save

echo "==> Verifying local health check on port 5095..."
sleep 2
curl -fsS http://127.0.0.1:5095/api/v1/health
echo ""
echo "==> Deploy complete!"
