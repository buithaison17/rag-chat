ptit-int14151-group09-rag-assistant/
├── .github/
│ └── workflows/
│ └── ci.yml # Kiểm tra lint/test/build cơ bản (mở rộng ở Tuần 8-9)
├── ai-service/ # Đường ống RAG, Embedding, LLM, Ragas (Python)
│ ├── app/
│ │ ├── ingestion.py # Đọc PDF/DOCX/TXT, làm sạch, chunking
│ │ ├── vectorstore.py # Quản lý collection/index theo từng Embedding
│ │ ├── rag_pipeline.py # Retrieval + Prompt + LLM orchestration
│ │ ├── evaluate.py # Đánh giá tự động bằng Ragas
│ │ └── main.py # FastAPI endpoints
│ ├── requirements.txt
│ └── Dockerfile
├── backend/ # Gateway / nghiệp vụ bổ sung (nếu dùng Spring Boot/API proxy)
├── frontend/ # Giao diện Web Chatbot (React)
├── data/
│ ├── raw/ # Tài liệu gốc (PDF, DOCX, TXT) - quản lý danh mục, cân nhắc dung lượng khi push
│ └── processed/ # Dữ liệu đã làm sạch / chunk
├── docs/
│ ├── architecture_4_layers.md # Sơ đồ & mô tả kiến trúc RAG 4 tầng (chốt ngày 12/12/2026)
│ └── coding_convention.md # Quy ước nhánh, commit, PR, đặt tên
├── .env.example
├── .gitignore
└── README.md
