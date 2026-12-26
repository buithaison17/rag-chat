# QUY ƯỚC LÀM VIỆC & MÃ NGUỒN (CODING CONVENTION)

**Môn học:** Phát triển các hệ thống thông minh (INT14151)  
**Đề tài 6:** Hệ thống Trợ lý Tự động Trả lời Câu hỏi Dựa trên Tài liệu Nội bộ (RAG-based Document QA Assistant)  
**Nhóm thực hiện:** Nhóm 9 (Trưởng nhóm: Bùi Thái Sơn; Thành viên: Nguyễn Dương Phương Trang, Phạm Nhật Tân, Phạm Hương Quỳnh)[cite: 7, 9, 10]

---

## 1. Mục tiêu

Tài liệu này thống nhất cách tổ chức nhánh Git, viết commit, mở Pull Request (PR), đặt tên biến/hàm/file và xử lý dữ liệu/mô hình để 4 thành viên làm việc song song hiệu quả, hạn chế xung đột code và đảm bảo tính đồng bộ cho toàn bộ đường ống RAG, hệ thống đánh giá Ragas và hạ tầng LLMOps[cite: 8, 9, 10].

---

## 2. Cấu trúc thư mục chuẩn của Repository

```text
├── .github/
│   └── workflows/          # CI/CD pipelines (GitHub Actions)
├── ai-service/               # Đường ống RAG, Embedding, LLM, Ragas (Python)
│   ├── app/
│   │   ├── ingestion.py      # Đọc PDF/DOCX/TXT, làm sạch, chunking
│   │   ├── vectorstore.py    # Quản lý collection/index theo từng Embedding
│   │   ├── rag_pipeline.py   # Retrieval, Hybrid Search/Rerank, Prompt, LLM
│   │   ├── evaluate.py       # Đánh giá tự động bằng Ragas
│   │   └── main.py           # FastAPI endpoints
│   ├── tests/                # Unit test & kiểm thử pipeline RAG
│   ├── requirements.txt
│   └── Dockerfile
├── backend/                  # Backend API / gateway bổ sung (nếu có)
├── frontend/                 # Web Chatbot (React) + cơ chế feedback người dùng
├── data/
│   ├── raw/                  # Tài liệu nội bộ gốc (PDF, DOCX, TXT)
│   └── processed/            # Dữ liệu đã làm sạch, chuẩn hóa và chia chunk
├── docs/
│   ├── architecture_4_layers.md
│   └── coding_convention.md
├── .env.example
├── .gitignore
└── README.md
```
