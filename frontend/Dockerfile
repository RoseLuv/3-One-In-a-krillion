# Builds the static site. In production, serve /app/dist and reverse-proxy /api to the
# backend on the same origin, falling back to index.html for other paths.
FROM node:22 AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
