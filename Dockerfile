FROM node:20-alpine

WORKDIR /app

# Build frontend
COPY package.json ./
RUN npm install --registry=https://registry.npmmirror.com
COPY . .
RUN npm run build

# Install server dependencies
WORKDIR /app/server
RUN npm install --registry=https://registry.npmmirror.com

WORKDIR /app

EXPOSE 3000

ENV NODE_ENV=production

CMD ["node", "server/index.js"]
