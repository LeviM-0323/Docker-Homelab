FROM node:22-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY astro.config.mjs ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM nginx:stable AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends libheif-examples wget \
    && rm -rf /var/lib/apt/lists/*
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY convert-heic.sh /docker-entrypoint.d/40-convert-heic.sh
RUN chmod +x /docker-entrypoint.d/40-convert-heic.sh

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/ || exit 1

FROM node:22-bookworm-slim AS api
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg libheif-examples libimage-exiftool-perl \
    && rm -rf /var/lib/apt/lists/*
COPY server ./server
COPY convert-heic.sh ./convert-heic.sh
RUN chmod +x ./convert-heic.sh \
    && mkdir -p /app/data /usr/share/nginx/html/images/gallery \
    && chown -R node:node /app /usr/share/nginx/html/images/gallery
ENV PORT=3001 \
    ENTRIES_DIR=/app/data \
    GALLERY_DIR=/usr/share/nginx/html/images/gallery \
    CONVERTER_SCRIPT=/app/convert-heic.sh
USER node
EXPOSE 3001
CMD ["node", "server/index.js"]
