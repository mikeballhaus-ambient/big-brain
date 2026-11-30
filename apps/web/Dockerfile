FROM node:22-alpine AS build
WORKDIR /repo

COPY package.json package-lock.json* ./
COPY apps/web/package.json apps/web/

RUN npm ci --workspace @big-brain/web --include-workspace-root 2>/dev/null \
  || npm install --workspace @big-brain/web --include-workspace-root

COPY apps/web apps/web

RUN npm run build -w @big-brain/web

FROM nginx:1.27-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80