# ─── Stage 1: Build & Compile ─────────────────────────────────────────────
FROM node:20-bookworm-slim AS builder

WORKDIR /app

# Enable automatic binary downloading for sharp and postgres embeds
ENV SHARP_IGNORE_GLOBAL_LIBVIPS=1

# Copy package descriptors first for optimal Docker layer caching
COPY package*.json ./
RUN npm ci

# Copy TypeScript configs, source code, and migration assets
COPY tsconfig.json ./
COPY scripts ./scripts
COPY src ./src

# Compile TypeScript and copy SQL migration files to dist/
RUN npm run build


# ─── Stage 2: Production Minimal Runtime ──────────────────────────────────
FROM node:20-bookworm-slim AS production

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

# Install production dependencies only
COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

# Copy built artifacts from Stage 1
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/package*.json ./

# Create uploads directory with appropriate permissions
RUN mkdir -p /app/uploads /app/logs && chown -R node:node /app

USER node
EXPOSE 5000

# Healthcheck checking real database & redis health endpoint
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD node -e 'fetch("http://localhost:5000/health").then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))'

# By default, launch the Express API server
CMD ["node", "dist/index.js"]
