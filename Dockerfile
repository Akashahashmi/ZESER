# Multi-stage production Dockerfile for ZESER (React/Vite + Express/TypeScript)
# Secrets and database credentials must be injected at runtime via environment variables.

FROM node:22-alpine AS builder
WORKDIR /app

# Install all dependencies (including Vite/TypeScript build tools)
COPY package*.json .npmrc* ./
RUN if [ -f package-lock.json ]; then npm ci --legacy-peer-deps --no-audit --no-fund; else npm install --legacy-peer-deps --no-audit --no-fund; fi

# Copy source needed to build the frontend bundle (no .env files copied)
COPY index.html tsconfig.json vite.config.ts firebase-applet-config.json ./
COPY src ./src

RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Install production runtime dependencies only
COPY package*.json .npmrc* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev --legacy-peer-deps --no-audit --no-fund; else npm install --omit=dev --legacy-peer-deps --no-audit --no-fund; fi && npm cache clean --force

# Copy compiled frontend bundle and required server runtime files
COPY --from=builder /app/dist ./dist
COPY server.ts tsconfig.json firebase-applet-config.json ./
COPY src ./src

# Run as non-root node user provided by official Node Alpine image
RUN chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "const p=process.env.PORT||3000;fetch('http://127.0.0.1:'+p+'/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "start"]
