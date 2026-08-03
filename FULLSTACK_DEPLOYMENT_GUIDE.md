# 🌐 FixIt Full-Stack Unified Deployment Guide

Your frontend (React/Vite) and backend (Node/Express/BullMQ) have been permanently united into a single, cohesive, production-grade application. You can now deploy the entire FixIt platform onto a single server or container instance with zero CORS headaches, zero reverse-proxy configuration complexity, and a single exposed HTTP port (Port 5000).

---

## 🏗️ How Unified Monolith Serving Works
When built for production:
1. **Frontend Compilation**: The React UI compiles via Vite into an optimized static distribution bundle (`frontend/dist`). During compilation, the API client automatically resolves to relative paths (`""`), so API requests (`/api/*`, `/auth/*`, `/bookings/*`, `/diagnose`) automatically hit whichever host/port serves the frontend.
2. **UI Asset Injection**: During the backend build (`npm --prefix backend run build`), our build script automatically injects the entire compiled React web app into `backend/public/` and `backend/dist/public/`, alongside required database SQL migration files.
3. **Single-Port Express Routing**: When running in production, the Express backend ([app.ts](file:///Users/tanmay/Downloads/fixit_Final-main/backend/src/app.ts)) acts as a unified traffic host on **Port 5000**:
   - First-priority evaluation is passed to API endpoints, health probes (`/health`), webhooks, and photo uploads.
   - Any static asset matching `/public` (Javascript bundles, CSS stylesheets, images, icons) is immediately served over Express static caching.
   - Any remaining navigation request (e.g. `/client/dashboard`, `/technician/available-jobs`, `/auth/login`) dynamically serves `index.html`, allowing React Router to seamlessly handle SPA client routing!

---

## 🚀 1-Click Bare-Metal / VPS / VM Deployment (Linux/macOS)

Whether deploying on an AWS EC2 instance, DigitalOcean Droplet, Ubuntu VPS, or on-premise Bare-Metal VM, deployment requires just one command from the project root:

### Step 1: Configure Environment Secrets
Make a copy of your production environment template and input your live PostgreSQL connection URI, Redis server URL, and authentication secrets:
```bash
cp backend/.env.example backend/.env
nano backend/.env
```

### Step 2: Run Automated Deploy Script
Execute the root deployment script. It will automatically install packages, compile both UI and Backend, perform pre-flight checks, run database migrations, and register running background processes with **PM2**:
```bash
./deploy.sh
```

### Process Management via PM2
Once deployed, PM2 manages both the combined Web+API HTTP server (`fixit-api`) and the background matching queue worker (`fixit-worker`):
```bash
cd backend
pm2 status                  # View CPU, Ram, and Up/Down status of processes
pm2 logs                    # Stream real-time logs for both frontend requests & background workers
pm2 reload all              # Trigger zero-downtime rolling service restarts
```

---

## 🐳 Container Deployment (Docker & Docker Compose)

A specialized multi-stage Dockerfile and Docker Compose orchestration stack reside in the project root, turning deployment into a single Docker command.

### Launch Full-Stack Stack (App + Worker + Postgres + Redis)
1. Configure `backend/.env` with your secret parameters:
   ```bash
   cp backend/.env.example backend/.env
   ```
2. Build and run the entire unified stack:
   ```bash
   docker-compose up -d --build
   ```

### Running Database Schema Migrations inside Docker
After booting the fresh database container for the first time, run the automated zero-dependency production schema migration command inside the active application container:
```bash
docker exec -it fixit_app_prod npm run db:migrate
```

---

## 📋 Root CLI Scripts Summary ([package.json](file:///Users/tanmay/Downloads/fixit_Final-main/package.json))

From the project root directory (`/Users/tanmay/Downloads/fixit_Final-main`), you can use these consolidated NPM workflow shortcuts:

| Command | Purpose |
| :--- | :--- |
| `npm run install:all` | Performs clean package installations across both frontend and backend directories. |
| `npm run build` | Compiles Vite UI bundle first, then builds TypeScript backend while embedding the UI & SQL files into public folders. |
| `npm run start` | Boots up the combined monolithic server on Port 5000 serving both API & Web UI. |
| `npm run start:worker` | Launches the BullMQ background queue consumer daemon for notifications, ranking sweeps, and escrow release. |
| `npm run db:migrate` | Runs PostgreSQL database schema migrations directly from compiled production Javascript files. |
| `npm run dev:backend` | Launches background database & local interactive dev servers for local troubleshooting. |
| `npm run dev:frontend` | Boots Vite development live-reload web server on port 5173. |

---

## ✅ Post-Deployment Health Probes & Verification
Test your newly deployed server immediately via terminal curl commands or browser inspection:

- **Web Dashboard**: Open `http://your-server-ip:5000/` in any web browser to view the FixIt UI!
- **Liveness Probe**: `curl -i http://localhost:5000/health` (Returns JSON verification that Redis is operational).
- **Deep Readiness Probe**: `curl -i http://localhost:5000/health/ready` (Verifies live connection pooling metrics against PostgreSQL and Redis simultaneously).
