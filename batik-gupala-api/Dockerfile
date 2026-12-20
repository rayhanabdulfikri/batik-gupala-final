FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    NPM_CONFIG_UPDATE_NOTIFIER=false

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
# Skrip operasional (mis. scripts/set-account.mjs) bisa dijalankan lewat docker compose exec.
COPY scripts ./scripts

EXPOSE 3000

# Env dibaca dari environment container (docker compose), bukan file .env di image.
CMD ["node", "src/server.js"]
