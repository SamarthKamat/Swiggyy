# CampusRun: React frontend + Flask backend in one image.
#   docker build -t campusrun . && docker run -p 10000:10000 campusrun   ->  http://localhost:10000/

# ---- 1 · build the React app (esbuild) ----
FROM node:22-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY brand /app/brand
COPY model/model.json model/survey.json /app/model/
COPY frontend ./
# build.mjs also exports the demo data for the backend to ../backend/campusrun/data/goa.json
RUN mkdir -p /app/backend/campusrun/data && node build.mjs

# ---- 2 · run it with Flask on Gunicorn ----
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1 PORT=10000
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install -r requirements.txt
COPY backend/campusrun ./campusrun
COPY --from=web /app/backend/campusrun/data/goa.json ./campusrun/data/goa.json
COPY --from=web /app/frontend/dist /app/frontend/dist
RUN useradd --create-home --uid 10001 campusrun
USER campusrun
EXPOSE 10000
# One process (every visitor's simulated account lives in its memory) with threads for concurrent visitors.
CMD ["sh", "-c", "exec gunicorn 'campusrun.app:create_app()' --bind 0.0.0.0:${PORT} --worker-class gthread --workers 1 --threads 32 --timeout 60 --graceful-timeout 20 --keep-alive 5 --forwarded-allow-ips '*' --access-logfile - --error-logfile -"]
