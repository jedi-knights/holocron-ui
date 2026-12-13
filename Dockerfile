# Multi-stage build for the holocron-ui dashboard.
#
# The runtime stage carries Next's standalone output (see
# `output: "standalone"` in next.config.ts) rather than a full
# node_modules install: ~40 MB of server plus the modules it actually
# reaches, instead of the whole dependency tree.

FROM node:25-alpine AS deps
WORKDIR /app
# corepack reads packageManager from package.json, so the image's pnpm
# and the lockfile's pnpm cannot disagree. Node 25's Alpine image no
# longer ships corepack preinstalled, so install it before enabling.
# --force is needed because the image already provides standalone
# yarn binaries in /usr/local/bin that corepack would otherwise
# collide with when installing its own yarn/yarnpkg shims.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN npm install -g corepack@latest --force
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

FROM node:25-alpine AS build
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install -g corepack@latest --force
# NEXT_BASE_PATH is baked into the standalone bundle at `pnpm build`.
# Pass via `fly deploy --build-arg NEXT_BASE_PATH=/holocron` or set
# [build.args] in fly.toml; unset keeps the root-mounted dev shape.
ARG NEXT_BASE_PATH=""
ENV NEXT_BASE_PATH=$NEXT_BASE_PATH
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN corepack enable && pnpm build

FROM node:25-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# server.js binds the loopback interface unless HOSTNAME says otherwise,
# which inside a container means nothing outside it can connect.
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

# Standalone output does not include the static assets or public/ —
# Next expects them copied alongside, and without them every page
# renders unstyled.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

# node:alpine ships an unprivileged `node` user; nothing here needs root.
USER node

EXPOSE 3000
CMD ["node", "server.js"]
