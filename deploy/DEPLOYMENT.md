# JCI Cast — Hostinger VPS Deployment & Operations Guide

Complete runbook for deploying, updating, and troubleshooting **JCI Cast** on the Hostinger VPS (`cast.jcitirupatiinnovations.com`, port `5095`).

> **Security Reminder:** This GitHub repository (`github.com/doraswamyraju/cast`) is **public**. Never commit `.env`, database passwords, JWT secrets, or integration keys. All secrets live exclusively in `/var/www/jci-cast/.env` on the VPS.

---

## 1. Architecture Summary on VPS

| Component | Details |
|---|---|
| Domain | `cast.jcitirupatiinnovations.com` |
| App Directory | `/var/www/jci-cast` |
| Media Storage | `/var/lib/jci-cast/media` (served directly by Nginx at `/media/`) |
| Node.js / PM2 Process | `jci-cast` listening on `127.0.0.1:5095` |
| Database | PostgreSQL (`jci_cast` DB, `jci_cast` user on `127.0.0.1:5432`) |
| Reverse Proxy & SSL | Nginx + Let's Encrypt (`certbot`) |

---

## 2. Routine Deployment (Every Update After Initial Setup)

Our standard workflow:
1. Develop & verify locally (`npm run typecheck && npm run build`).
2. Commit and push to `origin main`.
3. SSH into the Hostinger VPS and run:

```bash
cd /var/www/jci-cast && ./deploy/deploy.sh
```

What `deploy/deploy.sh` does automatically:
1. `git pull --ff-only origin main`
2. `npm ci --include=dev` *(installs devDependencies even when `NODE_ENV=production` is set)*
3. `npm run build` *(builds React web app, runs `prisma generate`, compiles TypeScript API)*
4. Sources `.env` and runs `npm run db:push` *(syncs Prisma schema changes to PostgreSQL)*
5. Reloads PM2 (`jci-cast`) with `--update-env` and saves PM2 state
6. Curls `http://127.0.0.1:5095/api/v1/health` to confirm `"status":"ok"` and `"database":"connected"`

---

## 3. First-Time VPS Setup (Reference)

### A. Install PostgreSQL (Ubuntu)
If `apt update` fails because of a stale mirror (e.g., `repos.del.extreme-ix.org`), comment out that mirror first:

```bash
sed -i '/repos\.del\.extreme-ix\.org/s/^/# /' /etc/apt/sources.list /etc/apt/sources.list.d/*.list 2>/dev/null || true
apt update && apt install -y postgresql postgresql-contrib
systemctl enable --now postgresql
```

*(If Ubuntu shows the purple `needrestart` screen, choose `<Cancel>` so unrelated running services are not restarted.)*

### B. Create Database & User
```bash
sudo -u postgres psql -c "CREATE USER jci_cast WITH PASSWORD 'YOUR_DB_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE jci_cast OWNER jci_cast;"
```

### C. Clone Repo & Create Media Directory
```bash
mkdir -p /var/lib/jci-cast/media
git clone https://github.com/doraswamyraju/cast.git /var/www/jci-cast
cd /var/www/jci-cast
```

### D. Create Production `.env`
**Important rules for `.env` (since `deploy.sh` runs `source .env`):**
1. **URL-encode special characters** in `DATABASE_URL` password (for example, `@` → `%40`, `#` → `%23`, `$` → `%24`).
2. **Double-quote any value with spaces** (e.g., `SEED_ADMIN_NAME="JCI Super Admin"`).
3. Generate random 64-char hex secrets with `openssl rand -hex 32`.

```bash
JWT_SECRET=$(openssl rand -hex 32)
JWT_REFRESH_SECRET=$(openssl rand -hex 32)
JCI_INTEGRATION_KEY=$(openssl rand -hex 32)

cat > /var/www/jci-cast/.env <<EOF
NODE_ENV=production
PORT=5095
HOST=0.0.0.0
APP_URL=https://cast.jcitirupatiinnovations.com
CORS_ORIGINS=https://cast.jcitirupatiinnovations.com
MEDIA_STORAGE_DIR=/var/lib/jci-cast/media
MAX_UPLOAD_MB=80
DATABASE_URL=postgresql://jci_cast:URL_ENCODED_DB_PASS@127.0.0.1:5432/jci_cast?schema=public
JWT_SECRET=${JWT_SECRET}
JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET}
JWT_ACCESS_EXPIRES_IN=1h
JWT_REFRESH_EXPIRES_DAYS=30
JCI_INTEGRATION_KEY=${JCI_INTEGRATION_KEY}
SEED_ADMIN_EMAIL=admin@jcitirupatiinnovations.com
SEED_ADMIN_PASSWORD=YOUR_ADMIN_PASSWORD
SEED_ADMIN_NAME="JCI Super Admin"
FIREBASE_API_KEY=YOUR_FIREBASE_WEB_API_KEY
FIREBASE_AUTH_DOMAIN=YOUR_PROJECT.firebaseapp.com
FIREBASE_PROJECT_ID=YOUR_FIREBASE_PROJECT_ID
FIREBASE_APP_ID=YOUR_FIREBASE_WEB_APP_ID
EOF
```

### E. Build, Sync Schema & Seed Initial Data
```bash
cd /var/www/jci-cast
chmod +x deploy/deploy.sh
./deploy/deploy.sh

# Seed the 8 default categories + initial Super Admin (safe to re-run)
set -a && source .env && set +a && npm run db:seed
```

### F. Configure Nginx & Free HTTPS (Let's Encrypt)
```bash
cp /var/www/jci-cast/deploy/nginx-cast.conf /etc/nginx/sites-available/cast.jcitirupatiinnovations.com
ln -sf /etc/nginx/sites-available/cast.jcitirupatiinnovations.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx

# Issue & auto-renew HTTPS certificate
certbot --nginx -d cast.jcitirupatiinnovations.com
```

---

## 4. Common Operations & Troubleshooting

### Check App Logs & Status
```bash
pm2 status
pm2 logs jci-cast --lines 100
curl -s http://127.0.0.1:5095/api/v1/health
```

### Backup PostgreSQL Database
```bash
mkdir -p /var/backups/jci-cast
sudo -u postgres pg_dump jci_cast | gzip > /var/backups/jci-cast/jci_cast_$(date +%F_%H%M).sql.gz
```

### Known Pitfalls Avoided by This Setup
| Issue | Cause | Solution |
|---|---|---|
| `TS7026` / missing `@types/react` on VPS build | `NODE_ENV=production` loaded before `npm ci` skips devDependencies | `deploy.sh` runs `npm ci --include=dev` before sourcing `.env` |
| `.env: line X: Super: command not found` | Unquoted spaces when bash sources `.env` | Always quote values with spaces: `SEED_ADMIN_NAME="JCI Super Admin"` |
| Prisma DB auth / host parse failure | Unencoded `@` in DB password inside `DATABASE_URL` | Replace `@` with `%40` in `DATABASE_URL` |
| `413 Request Entity Too Large` on MP4 upload | Nginx default 1 MB limit | `deploy/nginx-cast.conf` sets `client_max_body_size 100M;` |
| `git pull` blocked by local changes | Untracked/dirty build files | Run `git status` and discard generated files with `git checkout -- <file>` |
