# Build stage: install all dependencies and compile TypeScript.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# Run stage: only what the API needs, as a non-root user.
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY drizzle ./drizzle
COPY assets ./assets
USER node
EXPOSE 3000
# Apply migrations, load demo data into an empty database, then start the API.
CMD ["sh", "-c", "node dist/database/migrate.js && node dist/database/seed-cli.js && node dist/main.js"]
