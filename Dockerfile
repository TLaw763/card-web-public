# syntax=docker/dockerfile:1
# Cards production image (docs/hosting-imac.md), built on imac-server from a
# commit on GitHub main and tagged with its git SHA by infra/imac/deploy.sh.
# GitHub builds and starts it when a pull request changes it (pr-checks.yml).

FROM node:24-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# The version package.json pins ("packageManager").
RUN npm install -g pnpm@9.15.0

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
COPY vendor ./vendor
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
ENV CARD_WEB_STANDALONE=1
RUN pnpm build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
# robots.txt needs no card-api: a catalog outage must not restart the site.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/robots.txt > /dev/null || exit 1
CMD ["node", "server.js"]
