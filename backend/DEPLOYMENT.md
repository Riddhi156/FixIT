# FixIt Backend — Manual Production Deployment Guide

This document is the definitive guide for manually deploying the FixIt API server and BullMQ background queue processing system in a production environment (Bare Metal, VPS, EC2, DigitalOcean Droplet, or Docker).

---

## 🏛️ System Architecture & Services

A functioning FixIt backend production environment consists of **four distinct components**:
1. **PostgreSQL Database** (`>= 16`): Persistent storage for user profiles, jobs, transactions, and event tracking.
2. **Redis Server** (`>= 7`): Required for API Rate Limiting, Health Checks, and BullMQ task queues.
3. **FixIt API Server** (`@fixit/api`): Handles HTTP requests, webhooks, file uploads, and maintains a persistent connection for PostgreSQL `LISTEN/NOTIFY` triggers.
4. **FixIt Background Worker** (`@fixit/worker`): Consumes tasks off Redis BullMQ queues. **CRITICAL:** If this process is not running alongside the API server, HTTP endpoints will work, but matching escalation, push notifications, fair worker ranking sweeps, and escrow auto-releases will fail silently.

---

## 🛠️ Option A: Bare-Metal / VPS / VM Deployment (PM2 + Node.js)

This architecture runs directly on a Linux/macOS virtual machine using **PM2** as the production process supervisor.

### 1. Prerequisites
- **Node.js**: `v18.x` or higher (`v20 LTS` recommended).
- **PM2**: Global process supervisor (`npm install -g pm2`).
- **PostgreSQL & Redis**: Accessible locally or via remote connection URIs (e.g. Supabase, AWS RDS, Upstash, Render).

### 2. Turnkey Automated Deployment Script
We provide an automated, foolproof bash script that performs pre-flight verification, dependency installation, build compilation, SQL asset bundling, database migration, and PM2 deployment in a single command.

```bash
cd backend
# 1. Copy template and configure your secrets
cp .env.example .env
nano .env

# 2. Execute automated deployment script
./scripts/deploy-manual.sh
```

### 3. Step-by-Step Manual Breakdown (If Deploying Without Script)
If deploying step-by-step or integrating into a CD pipeline:

```bash
# 1. Enter directory and set up environment variables
cd backend
cp .env.example .env # Fill with actual database credentials and secrets

# 2. Install packages cleanly
npm ci --include=dev

# 3. Build compile TypeScript and copy required SQL schema/migration files into dist/
npm run build

# 4. Prepare local folders for logs and image uploads
mkdir -p uploads logs

# 5. Run PostgreSQL database migrations against production database
npm run db:migrate:prod

# 6. Start both API server & Queue Worker via PM2 ecosystem configuration
pm2 start ecosystem.config.cjs --env production
pm2 save
```

---

## 🐳 Option B: Container Deployment (Docker Compose)

For manual deployments using containers, a specialized multi-stage Dockerfile and Docker Compose production stack are built in.

### 1. Launch Stack
```bash
cd backend

# 1. Create .env file with secrets (database default passwords can be overridden here)
cp .env.example .env

# 2. Build and launch API, Worker, PostgreSQL, and Redis simultaneously
docker-compose -f docker-compose.prod.yml up --build -d
```

### 2. Running Migrations in Docker
After launching containers on a fresh database for the first time, apply the schema migrations:
```bash
docker exec -it fixit_api_prod node dist/db/migrate.js
```

---

## ⚙️ Environment Variables Checklist (`.env`)

Before starting the server in production (`NODE_ENV=production`), ensure these critical variables are correctly configured:

| Variable | Description & Requirement |
| :--- | :--- |
| `NODE_ENV` | Must be set to `production`. |
| `DATABASE_URL` | PostgreSQL connection string. SSL is auto-detected for hosted URIs. |
| `REDIS_URL` | Redis URI (e.g., `redis://127.0.0.1:6379`). Needed for queue connectivity. |
| `SUPABASE_URL` | **Mandatory in production:** Supabase URL for JWKS token verification. |
| `SUPABASE_JWT_SECRET`| Alternative shared-secret fallback for verifying legacy access tokens. |
| `API_PUBLIC_URL` | Public resolvable URL (e.g. `https://api.yourdomain.com`). Used for photo links. |
| `CORS_ORIGIN` | Comma-separated allowed web dashboard domains. |

---

## 🧪 Verification & Health Testing

Once deployed, verify that the backend is fully functional using the built-in observability and readiness probes:

### 1. Liveness & Redis Ping
```bash
curl -i http://localhost:5000/health
```
*Expected Response (`200 OK`):*
```json
{
  "status": "ok",
  "version": "0.1.0",
  "redis": { "ok": true, "latency_ms": 2, "error": null }
}
```

### 2. Deep Postgres Database & Readiness Check
```bash
curl -i http://localhost:5000/health/ready
```
*Expected Response (`200 OK`):*
```json
{
  "ready": true,
  "postgres": { "ok": true, "latency_ms": 5, "pool": { "total": 1, "idle": 1, "waiting": 0 }, "error": null },
  "redis": { "ok": true, "latency_ms": 1, "error": null }
}
```

### 3. Queue Depth Diagnostics
```bash
curl -i http://localhost:5000/health/queues
```

---

## 🔧 Maintenance & Troubleshooting

### PM2 Process Management
```bash
pm2 status                  # Check health, memory, and CPU usage of api and worker
pm2 logs                    # Stream consolidated logs from both processes
pm2 logs fixit-api          # View HTTP server logs specifically
pm2 logs fixit-worker       # View background queue execution logs specifically
pm2 reload all              # Zero-downtime rolling reload
```

### Common Issues & Resolutions
- **Crash: `Supabase Auth is not configured... Refusing to start in production`**
  - **Reason:** In `NODE_ENV=production`, at least one of `SUPABASE_URL` or `SUPABASE_JWT_SECRET` must be set in your `.env`. Old examples referenced `JWT_SECRET`, which is deprecated.
- **Crash: `ENOENT: no such file or directory, scandir .../dist/db/migrations`**
  - **Reason:** You compiled using bare `tsc` without executing `npm run build`. Always use `npm run build` so that `scripts/copy-assets.mjs` bundles required SQL assets into `dist/`.
- **Worker warnings: `connection unavailable (utilizing in-process memory fallback)`**
  - **Reason:** Redis server at `REDIS_URL` is disconnected or unreachable. The API rate limiter will drop back to in-memory tracking, but background queues (dispatch, notifications) will pause until Redis recovers.
