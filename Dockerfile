FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY controllers/ controllers/
COPY models/ models/
COPY views/ views/
COPY public/ public/
COPY deploy/start.js deploy/start.js
COPY routes.js server.js seed.js schema.sql ./
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3100 DATABASE=/data/skillfolio/portfolio.sqlite
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=6s --start-period=15s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "deploy/start.js"]
