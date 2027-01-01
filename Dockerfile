# syntax=docker/dockerfile:1

# --- Stage 1: Install dependencies & build full-stack Node.js bundle ---
FROM oven/bun:1-alpine AS builder
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .

# Public client-side Supabase config baked into the Vite bundle at build time.
# NEVER pass private keys (GEMINI_API_KEY, SUPABASE_SERVICE_ROLE_KEY) as build args;
# inject them only as Cloud Run runtime environment variables / secrets.
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_PUBLISHABLE_KEY=""
ARG VITE_SUPABASE_PROJECT_ID=""
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY \
    VITE_SUPABASE_PROJECT_ID=$VITE_SUPABASE_PROJECT_ID \
    NITRO_PRESET=node-server \
    NODE_ENV=production

RUN bun run build:node

# --- Stage 2: Minimal production runtime for Google Cloud Run ---
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    NITRO_HOST=0.0.0.0

COPY --from=builder --chown=node:node /app/.output ./.output
# Keep bundled demo book texts available on disk for Lex's offline fallback.
COPY --from=builder --chown=node:node /app/src/assets/demo-books ./src/assets/demo-books

USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", ".output/server/index.mjs"]
