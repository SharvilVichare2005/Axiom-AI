FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
RUN npm prune --omit=dev

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=8787 HOST=0.0.0.0 DATA_DIR=/app/data DATABASE_PATH=/app/data/axiom.sqlite UPLOAD_DIR=/app/data/uploads
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv \
    && python3 -m venv /opt/exports \
    && /opt/exports/bin/pip install --no-cache-dir PyMuPDF==1.28.2 pandas==2.3.3 openpyxl==3.1.5 \
    && rm -rf /var/lib/apt/lists/*
ENV PATH="/opt/exports/bin:${PATH}" PYTHONDONTWRITEBYTECODE=1
COPY --from=build --chown=node:node /app/server/export_*.py ./server/
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/dist-server ./dist-server
RUN mkdir -p /app/data/uploads && chown -R node:node /app/data
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD node -e "fetch('http://127.0.0.1:8787/api/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","dist-server/index.js"]
