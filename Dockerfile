FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
# Empty base = call the API on the same address as the page.
RUN VITE_API_BASE= npm run build

FROM python:3.12-slim
WORKDIR /app
# Tunnel opening hours are compared with local time; servers default to UTC.
ENV TZ=America/Toronto
RUN apt-get update && apt-get install -y --no-install-recommends tzdata && rm -rf /var/lib/apt/lists/*
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ backend/
COPY data/ data/
RUN python -m zipfile -e data/montreal_walk.graphml.zip data/
COPY --from=web /web/dist frontend/dist
CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]