FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.19.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY server/package.json server/package.json
RUN pnpm install --frozen-lockfile
COPY server server
RUN pnpm --filter @studysnap/server exec prisma generate && pnpm --filter @studysnap/server build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server/node_modules ./server/node_modules
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/prisma ./server/prisma
COPY --from=build /app/server/package.json ./server/package.json
USER node
EXPOSE 3000
CMD ["sh", "-c", "cd server && ./node_modules/.bin/prisma migrate deploy && node dist/main.js"]
