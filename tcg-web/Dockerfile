# syntax=docker/dockerfile:1

# --- Stage 1: Build estático de Vite + React ---
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

ARG VITE_KOFI_URL=""
ENV VITE_KOFI_URL=$VITE_KOFI_URL
ARG VITE_CF_ANALYTICS_TOKEN=""
ENV VITE_CF_ANALYTICS_TOKEN=$VITE_CF_ANALYTICS_TOKEN

COPY . .
RUN npm run build

# --- Stage 2: Caddy 2 (HTTPS automático + SPA + Reverse Proxy) ---
FROM caddy:2-alpine AS runtime

COPY --from=build /app/dist /srv/www

EXPOSE 80 443 443/udp
