# Tahap build: Vite + React -> file statis
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_API_URL=https://batikgupala.my.id
ARG VITE_AI_API_URL=/api/ai
ENV VITE_API_URL=$VITE_API_URL \
    VITE_AI_API_URL=$VITE_AI_API_URL

RUN npm run build

# Tahap serve: Nginx dengan konfigurasi dari volume deploy/nginx/active.conf
FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80 443
