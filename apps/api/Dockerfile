# syntax=docker/dockerfile:1

# ---------- build ----------
FROM node:22.23.1-alpine AS build
WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

COPY tsconfig*.json nest-cli.json ./
COPY src ./src

# Prisma 7 compiles a query compiler instead of downloading a Rust engine, so
# no native binary needs to match the runtime image.
RUN npx prisma generate
RUN npm run build

RUN npm prune --omit=dev

# ---------- runtime ----------
FROM node:22.23.1-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Never run the API as root.
RUN addgroup -S api && adduser -S api -G api

COPY --from=build --chown=api:api /app/node_modules ./node_modules
COPY --from=build --chown=api:api /app/dist ./dist
COPY --from=build --chown=api:api /app/prisma ./prisma
COPY --from=build --chown=api:api /app/package.json ./

USER api
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main"]
