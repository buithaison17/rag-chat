# Backend API Gateway (FastAPI + PostgreSQL)

## Chạy local (trong thư mục `backend/`)
```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8001
```

Swagger UI: http://localhost:8001/docs

## Chạy bằng Docker Compose (ở thư mục gốc dự án)
```bash
docker compose up -d --build
```

## Chạy test (không cần PostgreSQL hay AI Service đang chạy)
```bash
pip install -r requirements-dev.txt
python -m pytest
```
