FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN node ace build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/build ./
RUN npm ci --omit=dev && chown -R node:node /app

USER node
EXPOSE 3333
CMD ["node", "bin/server.js"]
