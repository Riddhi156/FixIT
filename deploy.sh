#!/usr/bin/env bash
# ==============================================================================
# FixIt Full-Stack Automated Manual Deployment Script (Vite UI + Express API)
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}"

echo "======================================================================"
echo "🚀 Starting FixIt Full-Stack Unified Production Deployment..."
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
echo "✅ Node.js runtime verification passed: $(node -v)"

# 2. Pre-flight Check: Ensure backend environment variables exist
if [ ! -f "backend/.env" ]; then
    echo "⚠️ NOTICE: No backend/.env file located. Initializing from template..."
    if [ -f "backend/.env.example" ]; then
        cp backend/.env.example backend/.env
        echo "⚠️ Created backend/.env from template. PLEASE STOP AND CONFIGURE YOUR CREDENTIALS BEFORE PROCEEDING."
        echo "   Edit backend/.env with your Supabase, Postgres, and Redis settings."
        exit 1
    else
        echo "❌ ERROR: backend/.env.example template missing."
        exit 1
    fi
fi
echo "✅ Backend production configuration (backend/.env) located."

# 3. Install frontend & backend packages
echo "======================================================================"
echo "📦 Installing application dependencies (Frontend & Backend)..."
echo "======================================================================"
npm --prefix frontend install
npm --prefix backend install

# 4. Compile React UI and Express TypeScript Backend
echo "======================================================================"
echo "🔨 Compiling Full-Stack UI and Backend production packages..."
echo "======================================================================"
npm run build

# Verify asset binding
if [ ! -f "backend/public/index.html" ] || [ ! -f "backend/dist/public/index.html" ]; then
    echo "❌ ERROR: Compiled React SPA UI failed to bundle into backend/public/."
    exit 1
fi

if [ ! -d "backend/dist/db/migrations" ] || [ -z "$(ls -A backend/dist/db/migrations/*.sql 2>/dev/null)" ]; then
    echo "❌ ERROR: SQL migration assets were not copied to backend/dist/db/migrations/."
    exit 1
fi
echo "✅ Full-Stack UI & Database SQL migrations successfully embedded!"

# 5. Prepare local server storage directories
mkdir -p backend/uploads backend/logs
echo "✅ Persistent directories verified: backend/uploads & backend/logs"

# 6. Execute Schema Migrations
echo "======================================================================"
echo "🗄️ Applying PostgreSQL schema updates to production database..."
echo "======================================================================"
if npm run db:migrate; then
    echo "✅ Database schema sync completed."
else
    echo "⚠️ WARNING: Automatic schema migration encountered an error (check Postgres connectivity & DATABASE_URL in backend/.env)."
    echo "   To re-run migrations later: npm run db:migrate"
fi

# 7. Process Supervision & Execution (PM2 / Manual)
echo "======================================================================"
echo "⚙️ Deploying Full-Stack Application & Queue Worker..."
echo "======================================================================"
cd backend
if command -v pm2 >/dev/null 2>&1; then
    echo "🔄 PM2 supervisor detected. Deploying via ecosystem.config.cjs..."
    if pm2 status | grep -q "fixit-api"; then
        echo "♻️ Performing zero-downtime rolling reload on existing processes..."
        pm2 reload ecosystem.config.cjs --env production
    else
        echo "▶️ Launching application processes under PM2 supervision..."
        pm2 start ecosystem.config.cjs --env production
    fi
    pm2 save --force
    echo ""
    echo "✅ DEPLOYMENT COMPLETE! The entire FixIt application (Web UI + API) is live on Port 5000."
    pm2 status
    echo ""
    echo "📊 Useful Operational Commands:"
    echo "   View live logs:      pm2 logs"
    echo "   Monitor server:      pm2 monit"
    echo "   Restart processes:   pm2 restart all"
else
    echo "⚠️ PM2 process supervisor is not installed on this system."
    echo "   To install PM2 globally: npm install -g pm2"
    echo ""
    echo "   To start manually without PM2:"
    echo "     Terminal 1 (Combined UI + API Server):  npm run start"
    echo "     Terminal 2 (BullMQ Queue Worker):       npm run start:worker"
    echo ""
    echo "✅ Full-Stack Build & Preparation Complete! Application ready to launch."
fi
