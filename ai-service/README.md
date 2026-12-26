# AI Service (RAG Document QA)

## Chạy local (Python 3.12, chạy trong thư mục ai-service)
    python -m venv .venv
    source .venv/bin/activate        # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    uvicorn app.main:app --reload --port 8000

Điền `GOOGLE_API_KEY` vào file `.env` ở thư mục gốc. Swagger UI: http://localhost:8000/docs

- Llama 3 / Mistral: cài Ollama rồi `ollama pull llama3`, `ollama pull mistral`.
- ada-002: cần `OPENAI_API_KEY`.
- BGE-M3, PhoBERT: tự tải từ Hugging Face ở lần dùng đầu (BGE-M3 vài GB).

## Gọi API
    curl -X POST localhost:8000/ingest -H "Content-Type: application/json" -d '{}'
    curl -X POST localhost:8000/chat -H "Content-Type: application/json" \
      -d '{"question":"Kiến trúc gồm mấy tầng?","llm":"gemini","hybrid":true}'

| Method | Path | Chức năng |
|---|---|---|
| GET | /health, /models | Trạng thái, danh sách mô hình |
| GET/POST | /documents | Liệt kê / tải lên (form field `file`) |
| DELETE | /documents/{name} | Xóa tài liệu trong data/raw |
| POST | /ingest | Lập lại index `{embedding, store}` |
| POST | /chat | `{question, embedding, llm, store, top_k, hybrid}` |
| POST | /agent/chat | Như /chat, agent tự chọn công cụ, tìm nhiều lượt |
| POST | /classify | `{texts:[...], model: phobert/lstm}` phân loại cảm xúc |
| POST | /evaluate | Ragas `{samples:[{question, ground_truth}], llm, embedding, judge}` |
| POST | /feedback | `{question, answer, rating: like/dislike, note}` |

Sau khi thêm/xóa tài liệu phải gọi lại /ingest cho từng cặp (embedding, store) đang dùng.
API chưa có xác thực, chỉ nên chạy trong mạng nội bộ.

## So sánh mô hình (CLO1)
    python -m app.evaluate --embeddings bge-m3 ada-002 phobert --llms gemini llama3 mistral
Kết quả: `data/processed/ragas_comparison.csv`. Câu hỏi mẫu ở `eval/testset.json`, nên thay bằng bộ lớn hơn.

## Huấn luyện phân loại cảm xúc
TSV mỗi dòng `câu<TAB>nhãn` (0 tiêu cực, 1 trung tính, 2 tích cực), ví dụ UIT-VSFC.

    python -m app.classifier --model lstm --train train.tsv --dev dev.tsv --test test.tsv
    python -m app.classifier --model phobert --train train.tsv --dev dev.tsv --test test.tsv

Checkpoint lưu ở `models/` (đổi bằng `MODEL_DIR`). Docker: thêm `-v "$PWD/models:/workspace/models"`.

## Test (không cần API key)
    pip install -r requirements-dev.txt
    python -m pytest

## Docker (chạy ở thư mục gốc dự án)
    docker build -t rag-ai ./ai-service
    docker run -p 8000:8000 --env-file .env -e OLLAMA_BASE_URL=http://host.docker.internal:11434 \
      -v "$PWD/data:/workspace/data" -v "$PWD/chroma_db:/workspace/chroma_db" \
      -v "$PWD/faiss_index:/workspace/faiss_index" -v "$PWD/.cache:/workspace/.cache" rag-ai

Trên Linux thêm `--add-host=host.docker.internal:host-gateway`.
