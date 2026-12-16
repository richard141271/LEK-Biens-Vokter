# ============================================================
# LEK-Biens Vokter - Dockerfile (self-host)
# Brukes for BV prod og BV staging.
# ============================================================

# ---- Build stage ----
FROM node:22-alpine AS builder
WORKDIR /app

# Byggverktøy (noen avhengigheter trenger kompilering)
RUN apk add --no-cache python3 make g++ git

COPY package*.json ./
# Hopp over nedlasting av Chrome (vi bruker systemets chromium i runtime)
ENV PUPPETEER_SKIP_DOWNLOAD=true
RUN npm ci

# onnxruntime-node krever glibc og fungerer ikke på Alpine.
# Erstatt det med onnxruntime-web (WASM) som fungerer på Alpine.
RUN echo "module.exports = require('onnxruntime-web');" > node_modules/onnxruntime-node/dist/index.js

COPY . .

# Build-revision (for debugging i appen)
ARG GITHUB_SHA=local
ENV NEXT_PUBLIC_BUILD_REVISION=$GITHUB_SHA

# Supabase (NEXT_PUBLIC_ vars må være tilgjengelig ved BUILD-tidspunkt
# for a bli inkludert i klientkoden. Sendes som build args fra compose.)
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY

RUN npm run build

# ---- Runtime stage ----
FROM node:22-alpine AS runner
WORKDIR /app

# Chromium + systemavhengigheter (erstatter @sparticuz/chromium på serverless)
RUN apk add --no-cache \
      chromium \
      nss \
      freetype \
      harfbuzz \
      ca-certificates \
      tini \
    && addgroup -S app && adduser -S app -G app

ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
    NODE_ENV=production

COPY --from=builder /app/package*.json ./
RUN npm ci --omit=dev

# onnxruntime-node krever glibc og fungerer ikke på Alpine.
# Erstatt det med onnxruntime-web (WASM) som fungerer på Alpine.
RUN echo "module.exports = require('onnxruntime-web');" > node_modules/onnxruntime-node/dist/index.js

COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.js ./next.config.js

# App-brukeren må skrive til .next/cache (bildeoptimalisering osv.)
# og /tmp/transformers-cache (CLIP-modell cache).
RUN mkdir -p /tmp/transformers-cache && chown -R app:app /app/.next /tmp/transformers-cache

USER app
EXPOSE 3000

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3000"]
