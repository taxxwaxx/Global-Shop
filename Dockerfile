FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev
ENV DATA_DIR=/data NODE_ENV=production
VOLUME /data
EXPOSE 4000
CMD ["sh", "-c", "node scripts/seed.js && node server/index.js"]
