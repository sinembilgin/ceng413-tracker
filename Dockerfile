FROM node:22.21-bookworm-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY src ./src

FROM node:22.21-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ARG CACHE_BUST=20261219
RUN apt-get update \
  && apt-get install -y --no-install-recommends --only-upgrade login passwd \
  && apt-get upgrade -y \
  && rm -rf /var/lib/apt/lists/* \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /usr/local/lib/node_modules/corepack /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/src ./src
USER 65532
EXPOSE 8080
CMD ["node", "src/index.js"]
