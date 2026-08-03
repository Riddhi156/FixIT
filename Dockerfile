# ==============================================================================
# FixIt Unified Full-Stack Production Dockerfile (Monolith Single-Port Deploy)
# ==============================================================================

# ─── Stage 1: Build React/Vite Frontend ───────────────────────────────────
FROM node:20-bookworm-slim AS frontend-builder
WORKDIR /workspace/frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend ./
# Building production frontend bundle (API calls use relative urls in PROD)
RUN npm run build


# ─── Stage 2: Build Express/TypeScript Backend & Bundle UI ────────────────
FROM node:20-bookworm-slim AS backend-builder
WORKDIR /workspace/backend

ENV SHARP_IGNORE_GLOBAL_LIBVIPS=1
COPY backend/package*.json ./
RUN npm ci

COPY backend ./
# Copy compiled React UI from Stage 1 into workspace so copy-assets.mjs can embed it
COPY --from=frontend-builder /workspace/frontend/dist /workspace/frontend/dist

# Compile TypeScript, copy SQL migration schemas, and bundle React UI into public/
RUN npm run build


# ─── Stage 3: Minimal Production Monolithic Runtime ────────────────────────
FROM node:20-bookworm-slim AS production
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000
ENV SHARP_IGNORE_GLOBAL_LIBVIPS=1

# Install only production dependencies for lightweight container size
COPY backend/package*.json ./
RUN npm ci --only=production && npm cache clean --force

# Copy compiled backend scripts, distribution files, and embedded SPA UI
COPY --from=backend-builder /workspace/backend/dist ./dist
COPY --from=backend-builder /workspace/backend/public ./public
COPY --from=backend-builder /workspace/backend/scripts ./scripts
COPY --from=backend-builder /workspace/backend/package*.json ./

# Prepare required storage volumes with appropriate non-root ownership
RUN mkdir -p /app/uploads /app/logs && chown -R node:node /app

USER node
EXPOSE 5000

# Health probe validating database connection and application responsiveness
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD node -e 'fetch("http://localhost:5000/health").then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))'

# By default, start the Express HTTP server (which also serves the React UI)
CMD ["node", "dist/index.js"]
