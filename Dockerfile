FROM node:24-bookworm-slim AS frontend
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN VITE_CLOUDFORGE_PUBLIC_DEMO=true npm run build

FROM python:3.11-slim
WORKDIR /app
RUN pip install --no-cache-dir fastapi==0.115.6 uvicorn==0.34.0
COPY backend/app/public_demo.py ./backend/app/public_demo.py
COPY --from=frontend /web/dist ./frontend/dist
EXPOSE 10000
CMD ["sh", "-c", "exec python -m uvicorn public_demo:app --app-dir backend/app --host 0.0.0.0 --port ${PORT:-10000}"]
