# JCI Cast — Digital Advertising Network

Self-hosted Digital Out-of-Home (DOOH) advertising platform for **JCI Tirupati Innovations**, running directly on Hostinger VPS behind Nginx at `cast.jcitirupatiinnovations.com` (port `5095`).

## Structure

- `apps/api` — Versioned Node.js + Express + TypeScript REST API (`/api/v1/*`) that also serves the built web frontend in production.
- `apps/web` — React + Vite + Tailwind web application (Admin Dashboard & Member Portal).
- `deploy/` — Nginx config (`nginx-cast.conf`) and VPS deployment script (`deploy.sh`).
- `ecosystem.config.cjs` — PM2 process configuration.

## Local Development

```bash
npm install
cp .env.example .env

# Terminal 1 (API on :5095)
npm run dev:api

# Terminal 2 (Web on :5173, proxies /api to :5095)
npm run dev:web
```

## First-Time VPS Deployment (Hostinger)

```bash
# 1. Clone repo & prepare media directory
sudo mkdir -p /var/lib/jci-cast/media
sudo chown -R $USER:$USER /var/lib/jci-cast
git clone https://github.com/doraswamyraju/cast.git /var/www/jci-cast
cd /var/www/jci-cast

# 2. Create production .env (never commit this file)
cp .env.example .env
nano .env

# 3. Install, build & start via PM2
chmod +x deploy/deploy.sh
./deploy/deploy.sh

# 4. Configure Nginx + SSL (Let's Encrypt)
sudo cp deploy/nginx-cast.conf /etc/nginx/sites-available/cast.jcitirupatiinnovations.com
sudo ln -sf /etc/nginx/sites-available/cast.jcitirupatiinnovations.com /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d cast.jcitirupatiinnovations.com
```

## Subsequent Deploys on VPS

```bash
cd /var/www/jci-cast && ./deploy/deploy.sh
```
