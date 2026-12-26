# RAG Assistant — Frontend (React + Vite + TypeScript + Tailwind CSS)

## Chạy local (trong thư mục `frontend/`)
```bash
npm install
npm run dev
```
Mở http://localhost:5173 (tự động proxy `/api` và `/health` sang Backend tại `http://localhost:8001`).

## Kiểm tra chất lượng & Build production
```bash
npm run lint
npm run build
```

## Chạy toàn bộ stack bằng Docker Compose (ở thư mục gốc dự án)
```bash
docker compose up -d --build
```
Truy cập giao diện tại http://localhost:3000.
