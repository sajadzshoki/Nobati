FROM node:22-alpine AS builder
WORKDIR /app

ARG NUXT_PUBLIC_API_MODE=api
ARG NUXT_PUBLIC_API_BASE_URL=https://api.nobati.ir
ENV NUXT_PUBLIC_API_MODE=${NUXT_PUBLIC_API_MODE}
ENV NUXT_PUBLIC_API_BASE_URL=${NUXT_PUBLIC_API_BASE_URL}

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npx nuxt build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

COPY --from=builder /app/.output ./.output
RUN chown -R node:node /app

USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
