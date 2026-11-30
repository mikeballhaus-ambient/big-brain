FROM node:22-alpine AS build
WORKDIR /repo

RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json* ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN npm ci --workspace @big-brain/shared --workspace @big-brain/api --include-workspace-root 2>/dev/null \
  || npm install --workspace @big-brain/shared --workspace @big-brain/api --include-workspace-root

COPY packages/shared packages/shared
COPY apps/api apps/api

RUN npm run build -w @big-brain/shared && npm run build -w @big-brain/api

FROM node:22-alpine
WORKDIR /repo

RUN apk add --no-cache python3 make g++ curl bash \
    && curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="/usr/local" sh

ENV NODE_ENV=production
ENV PORT=4100

COPY package.json package-lock.json* ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN npm ci --omit=dev --workspace @big-brain/shared --workspace @big-brain/api --include-workspace-root 2>/dev/null \
  || npm install --omit=dev --workspace @big-brain/shared --workspace @big-brain/api --include-workspace-root

COPY --from=build /repo/packages/shared/dist packages/shared/dist
COPY --from=build /repo/apps/api/dist apps/api/dist

EXPOSE 4100
CMD ["node", "apps/api/dist/index.js"]