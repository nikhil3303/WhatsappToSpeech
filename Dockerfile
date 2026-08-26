# Multi-stage Dockerfile for WhatsApp TTS Loudspeaker Application
FROM node:22-alpine AS builder

WORKDIR /app

# Copy dependency manifests
COPY package*.json tsconfig.json ./

# Install all dependencies including devDependencies for build
RUN npm ci

# Copy source files
COPY src/ ./src/
COPY public/ ./public/

# Build TypeScript to dist
RUN npm run build

# Production runtime stage
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0
ENV SESSION_DIR=/app/data/auth_info

# Copy package files and install only production dependencies
COPY package*.json ./
RUN npm ci --only=production

# Copy compiled files and static assets
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public

# Create persistent storage folder for WhatsApp authentication tokens
RUN mkdir -p /app/data/auth_info && chown -R node:node /app/data

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

CMD ["node", "dist/index.js"]
