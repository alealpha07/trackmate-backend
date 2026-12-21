FROM node:24-slim AS build
WORKDIR /usr/src/app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build && npm prune --omit=dev

FROM node:24-slim
WORKDIR /usr/src/app
ENV NODE_ENV=production
COPY --from=build /usr/src/app/package.json ./
COPY --from=build /usr/src/app/node_modules ./node_modules
COPY --from=build /usr/src/app/dist ./dist
COPY --from=build /usr/src/app/web ./web
COPY --from=build /usr/src/app/public ./public
COPY --from=build /usr/src/app/locales ./locales
COPY --from=build /usr/src/app/legal ./legal
COPY --from=build /usr/src/app/prisma ./prisma
# prisma migrate deploy loads its config, which reads the database path from src
COPY --from=build /usr/src/app/prisma.config.ts ./
COPY --from=build /usr/src/app/src/databaseUrl.ts ./src/databaseUrl.ts
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
