# Production container for FUL Insight TV Frame Video Engine (Render / Docker)
FROM node:22-slim

# Install FFmpeg, ffprobe, and crisp sans-serif fonts used by SVG broadcast overlays
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    fontconfig \
    fonts-liberation \
    fonts-dejavu-core \
    fonts-noto-core \
    ca-certificates \
  && fc-cache -f \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies and build both Vite client and bundled Express server
COPY package.json ./
RUN npm install --include=dev --no-audit --no-fund

COPY . .
RUN npm run build && npm prune --omit=dev

# Ensure runtime temp directory exists
RUN mkdir -p /app/.tmp/ful-insight-tv

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "dist-server/server.mjs"]
