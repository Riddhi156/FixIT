#!/usr/bin/env bash
# ==============================================================================
# FixIt Backend Automated Manual Deployment Script (Bare-Metal / VPS / VM)
# ==============================================================================
set -euo pipefail

# Ensure we are executing from the backend directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${BACKEND_DIR}"

echo "======================================================================"
echo "🚀 Starting FixIt Backend Manual Production Deployment..."
echo "======================================================================"

# 1. Pre-flight Check: Verify Node.js Version
if ! command -v node >/dev/null 2>&1; then
    echo "❌ ERROR: Node.js is not installed or not in PATH."
    exit 1
fi

NODE_VERSION=$(node -v | cut -d 'v' -f 2 | cut -d '.' -f 1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ ERROR: Node.js version 18 or higher is required (current: $(node -v))."
    exit 1
fi
echo "✅ Node.js version check passed: $(node -v)"

# 2. Pre-flight Check: Verify .env exists
if [ ! -f "${BACKEND_DIR}/.env" ]; then
    echo "❌ ERROR: No .env file found in ${BACKEND_DIR}."
    echo "   Please copy .env.example to .env and configure all production credentials:"
    echo "     cp .env.example .env"
    exit 1
fi
echo "✅ Environment file (.env) located."

# 3. Install dependencies cleanly
echo "======================================================================"
echo "📦 Installing npm dependencies..."
echo "======================================================================"
if [ -f "package-lock.json" ]; then
    npm ci --include=dev
else
    npm install
fi

# 4. Compile TypeScript & Copy SQL assets
echo "======================================================================"
echo "🔨 Compiling TypeScript & building production distribution..."
echo "======================================================================"
npm run build

# Verify critical asset bundling (Issue #1 check)
if [ ! -d "dist/db/migrations" ] || [ -z "$(ls -A dist/db/migrations/*.sql 2>/dev/null)" ]; then
    echo "❌ ERROR: SQL migration assets were not copied to dist/db/migrations."
    exit 1
fi
echo "✅ SQL migrations & schema assets successfully bundled into dist/"

# 5. Prepare storage and logging directories
mkdir -p "${BACKEND_DIR}/uploads" "${BACKEND_DIR}/logs"
echo "✅ Directories initialized: ./uploads, ./logs"

# 6. Run Database Migrations
echo "======================================================================"
echo "🗄️ Executing PostgreSQL database migrations..."
echo "======================================================================"
if npm run db:migrate:prod; then
    echo "✅ Database schema migration complete."
else
    echo "⚠️ WARNING: Automatic database migration failed (check Postgres connectivity & DATABASE_URL in .env)."
    echo "   You can re-run migrations manually with: npm run db:migrate:prod"
fi

# 7. Process Management & Launch via PM2
echo "======================================================================"
echo "⚙️ Starting / Reloading application processes..."
echo "======================================================================"
if command -v pm2 >/dev/null 2>&1; then
    echo "🔄 PM2 detected. Deploying processes via ecosystem.config.cjs..."
    
    # Check if processes are already managed by PM2
    if pm2 status | grep -q "fixit-api"; then
        echo "♻️ Reloading existing fixit-api and fixit-worker processes..."
        pm2 reload ecosystem.config.cjs --env production
    else
        echo "▶️ Starting fresh fixit-api and fixit-worker processes..."
        pm2 start ecosystem.config.cjs --env production
    fi
    
    # Save running processes to survive machine reboot
    pm2 save --force
    echo ""
    echo "✅ Deployment Successful! Current PM2 Status:"
    pm2 status
    echo ""
    echo "📊 Useful PM2 commands:"
    echo "   View live logs:      pm2 logs"
    echo "   Monitor resources:   pm2 monit"
    echo "   Restart services:    pm2 restart all"
else
    echo "⚠️ PM2 process manager is not installed on this server."
    echo "   To install PM2 globally: npm install -g pm2"
    echo ""
    echo "   To start manually without PM2 in background screens/tabs:"
    echo "     Tab 1 (API Server):      NODE_ENV=production node dist/index.js"
    echo "     Tab 2 (Queue Worker):    NODE_ENV=production node dist/queues/worker.js"
    echo ""
    echo "✅ Build & preparation complete!"
fi
