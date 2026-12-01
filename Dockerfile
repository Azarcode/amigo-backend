# ==============================================================================
# Stage 1: Build & Generate Prisma Client
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Install native build toolchain for packages like argon2 if prebuilds are unavailable
RUN apk add --no-cache python3 make g++

# Enable corepack and match the workspace pnpm version
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate

# Install all dependencies (including devDependencies for build & prisma generate)
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Copy Prisma schema/config and generate Prisma Client
# A non-secret dummy URL satisfies prisma.config.ts env() without touching any DB
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" pnpm prisma:generate

# Copy TypeScript config and source, then compile to dist/
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN pnpm build

# Strip devDependencies while retaining generated Prisma Client artifacts
RUN CI=true pnpm prune --prod

# ==============================================================================
# Stage 2: Lightweight Production Runtime
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /app

# dumb-init ensures clean PID 1 signal forwarding for graceful DB pool shutdown
RUN apk add --no-cache dumb-init

ENV NODE_ENV=production
ENV PORT=3001

# Copy runtime artifacts owned by non-root 'node' user
COPY --chown=node:node package.json ./
COPY --chown=node:node --from=builder /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/dist ./dist
COPY --chown=node:node prisma ./prisma

USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "const net=require('net');const s=net.connect(Number(process.env.PORT||3001),'127.0.0.1',()=>process.exit(0));s.on('error',()=>process.exit(1));"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "--input-type=module", "-e", "for (const [k, v] of Object.entries(process.env)) { if (v && v.length >= 2 && ((v[0] === '\"' && v.at(-1) === '\"') || (v[0] === \"'\" && v.at(-1) === \"'\"))) process.env[k] = v.slice(1, -1); } await import('./dist/main.js');"]
