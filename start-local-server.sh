#!/usr/bin/env bash
# ==============================================================================
# FixIt All-In-One Unified Local Monolith Runner (Zero Setup Required)
# ==============================================================================
set -e

# Ensure we cleanly terminate all background services (Postgres, Redis, Worker) upon Ctrl+C / exit
trap 'echo "\n🛑 Shutting down FixIt databases and background application workers..."; kill 0 2>/dev/null || true' EXIT INT TERM

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}"

echo "======================================================================"
echo "🚀 Initializing FixIt Local Infrastructure (Postgres & Redis)..."
echo "======================================================================"

# 1. Start local embedded PostgreSQL if port 5432 is not active
if ! nc -z localhost 5432 2>/dev/null; then
    echo "🐘 Starting local embedded Postgres cluster on Port 5432..."
    npm --prefix backend run dev:db >/dev/null 2>&1 &
fi

# 2. Start local Redis server if port 6379 is not active
if ! nc -z localhost 6379 2>/dev/null; then
    if command -v redis-server >/dev/null 2>&1; then
        echo "⚡ Starting lightweight local Redis server on Port 6379..."
        redis-server --port 6379 --save "" --appendonly no >/dev/null 2>&1 &
    else
        echo "⚠️ WARNING: redis-server binary not found in PATH. Rate limiter will use fallback."
    fi
fi

# Give local infrastructure time to boot and bind TCP ports
echo "⏳ Waiting 4 seconds for PostgreSQL and Redis to initialize..."
sleep 4

# Verify Postgres connection before attempting migration
if nc -z localhost 5432 2>/dev/null; then
    echo "✅ PostgreSQL connection active and ready on Port 5432."
else
    echo "⚠️ WARNING: Port 5432 not responding yet, waiting another 3 seconds..."
    sleep 3
fi

# 3. Apply Database Migrations & Schemas
echo "======================================================================"
echo "🗄️ Executing PostgreSQL database migrations & ensuring tables exist..."
echo "======================================================================"
npm --prefix backend run db:migrate:prod || {
    echo "⚠️ Note: Compiled migration runner threw an error, trying developer TypeScript engine..."
    npm --prefix backend run db:migrate
}

# 4. Launch Background Worker & Web/API Server
echo "======================================================================"
echo "🌟 Starting FixIt Combined Full-Stack Monolith & Queue Engine..."
echo "======================================================================"

PORT_SETTING=$(grep -E "^API_PORT=" backend/.env 2>/dev/null | cut -d '=' -f 2 || echo "5001")
PORT=${PORT_SETTING:-5001}

echo ""
echo "🔥 FIXIT IS LIVE! Access your unified full-stack application at:"
echo "👉 Web Dashboard & UI:  http://localhost:${PORT}/"
echo "👉 Health Diagnostics:  http://localhost:${PORT}/health"
echo ""
echo "Press [Ctrl + C] anytime to shut down the server and all local databases cleanly."
echo "──────────────────────────────────────────────────────────────────────"

# Start Queue worker daemon in background from backend folder
(cd backend && node dist/queues/worker.js) &
WORKER_PID=$!
echo "✅ BullMQ Background Matching Worker running with PID ${WORKER_PID}"

# Start Express server in foreground from backend folder to stream logs to terminal
cd backend && node dist/index.js
