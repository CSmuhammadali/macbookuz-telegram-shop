# Builds both frontends and serves them (plus /media) with nginx; proxies /api to Django.
FROM node:22-alpine AS miniapp
WORKDIR /build
COPY miniapp/package.json miniapp/package-lock.json ./
RUN npm ci
COPY miniapp/ .
RUN npm run build

FROM node:22-alpine AS admin
WORKDIR /build
COPY admin/package.json admin/package-lock.json ./
RUN npm ci
COPY admin/ .
RUN npm run build

FROM nginx:1.27-alpine
RUN rm /etc/nginx/conf.d/default.conf
COPY infrastructure/nginx/nginx.conf /etc/nginx/nginx.conf
COPY infrastructure/nginx/templates/ /etc/nginx/templates/
COPY infrastructure/nginx/snippets/ /etc/nginx/snippets/
COPY --from=miniapp /build/dist /usr/share/nginx/miniapp
COPY --from=admin /build/dist /usr/share/nginx/dashboard
