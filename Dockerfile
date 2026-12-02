# syntax=docker/dockerfile:1
# Build: vite build (butuh VITE_SUPABASE_* sebagai build ARG) -> runtime Node slim
# yang menjalankan server mandiri server/fly.mjs (statis dist/ + /api/*).

FROM node:22 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Build ARG: nilai-nilai ini dibakar ke dalam bundle JS (kunci anon, aman dipublikasikan).
# Jangan isi nilai rahasia di sini — isi dari Fly: fly deploy --build-arg VITE_SUPABASE_URL=... --build-arg VITE_SUPABASE_ANON_KEY=...
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_ANON_KEY=""
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/src ./src
EXPOSE 8080
CMD ["node", "server/fly.mjs"]
