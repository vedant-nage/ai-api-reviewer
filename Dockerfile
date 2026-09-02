# ==========================================
# Stage 1: Dependency Builder
# ==========================================
FROM node:20-alpine AS builder

WORKDIR /usr/src/app

# Install dependencies using lockfile
COPY package.json package-lock.json ./
RUN npm ci --only=production --ignore-scripts

# ==========================================
# Stage 2: Production Minimal Runtime
# ==========================================
FROM node:20-alpine AS runner

WORKDIR /usr/src/app

ENV NODE_ENV=production
ENV PORT=3000

# Security: Run as unprivileged node user
USER node

# Copy production node_modules and application code with proper ownership
COPY --chown=node:node --from=builder /usr/src/app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node src/ ./src
COPY --chown=node:node public/ ./public

EXPOSE 3000

CMD ["node", "src/server.js"]