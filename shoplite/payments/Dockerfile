FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
# v1 is the good release. v2 is the deliberately bad one of the "bad deploy" fault.
ARG APP_VERSION=v1
ENV NODE_ENV=production APP_VERSION=$APP_VERSION
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
USER node
EXPOSE 4002
CMD ["node", "dist/main.js"]
