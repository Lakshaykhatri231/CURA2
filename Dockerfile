# ---- build ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Optional hospital call-system endpoint (see .env.example); empty = on-screen display only
ARG VITE_CALL_SYSTEM_URL=
ENV VITE_CALL_SYSTEM_URL=$VITE_CALL_SYSTEM_URL
RUN npm run build

# ---- AI proxy (Sarvam + Gemini) ----
# Holds the API keys at runtime (from the environment, never baked into the
# image). The web container forwards /api/ai/* here. Without keys it answers
# 503 and the app uses its local engine.
FROM node:22-alpine AS api
WORKDIR /srv
COPY server ./server
ENV PORT=8787
EXPOSE 8787
USER node
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8787/healthz >/dev/null || exit 1
CMD ["node", "server/index.mjs"]

# ---- serve (default target) ----
FROM nginx:1.27-alpine AS web
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1
