# syntax=docker/dockerfile:1

# ---- build: compile the web UI and bundle the server ----
FROM node:24-alpine AS build
WORKDIR /src
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY packages/server/package.json packages/server/
COPY packages/web/package.json packages/web/
COPY packages/site/package.json packages/site/
RUN npm ci --no-audit --no-fund
COPY packages ./packages
RUN npm run build

# ---- deps: only the server's runtime dependencies ----
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/server/package.json packages/server/
COPY packages/web/package.json packages/web/
COPY packages/site/package.json packages/site/
RUN npm ci --omit=dev --workspace @saynomore/server --no-audit --no-fund && rm -rf node_modules/@saynomore

# ---- runtime ----
FROM node:24-alpine
LABEL org.opencontainers.image.title="Say No More" \
      org.opencontainers.image.description="Private, self-hosted subscription money-leak finder" \
      org.opencontainers.image.source="https://github.com/kranthi0003/saynomore" \
      org.opencontainers.image.licenses="MIT"
ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0 \
    DATA_DIR=/data \
    WEB_DIR=/app/web
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /src/packages/server/dist ./server
COPY --from=build /src/packages/web/dist ./web
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8080/api/health > /dev/null || exit 1
CMD ["node", "server/server.mjs"]
