+-----------------------------------------------------------------------+
| 1. TẦNG GIAO DIỆN (Presentation Layer - Web Chatbot React)            |
|    - Khung hội thoại hỏi đáp tài liệu nội bộ (streaming / phản hồi)  |
|    - Hộp hiển thị nguồn trích dẫn (tên file, trang/mục, đoạn liên quan)|
|    - Nút thu thập phản hồi người dùng (Like/Dislike, ghi chú sai sót)   |
+-----------------------------------+-----------------------------------+
                                    | HTTP / REST API
                                    v
+-----------------------------------------------------------------------+
| 2. TẦNG ỨNG DỤNG & ĐIỀU PHỐI RAG (Application Layer)                  |
|    - FastAPI / Backend API: xác thực request, định tuyến luồng hỏi đáp |
|    - Đường ống Ingestion: đọc PDF/DOCX/TXT -> làm sạch -> chunking    |
|    - Đường ống Retrieval & Generation (LangChain / LlamaIndex):         |
|      + Truy xuất ngữ cảnh (Vector / Hybrid / Rerank theo Embedding)   |
|      + System Prompt ràng buộc ngữ cảnh + bắt buộc trích dẫn nguồn     |
|      + Điều phối 3 LLM: Llama 3, Mistral 7B, Gemini API (CLO1)         |
+----------------+---------------------------------------+--------------+
                 |                                       |
    Đọc/ghi chunk|                                       | Ghi log đánh giá &
    & vector     |                                       | phản hồi người dùng
                 v                                       v
+-----------------------------------+   +-------------------------------+
| 3. TẦNG LƯU TRỮ (Storage Layer)   |   | 4. TẦNG HẠ TẦNG & LLMOPS      |
|    - Kho tài liệu raw & processed |   |    (Infrastructure Layer)     |
|      (PDF, DOCX, TXT + metadata)  |   |    - Docker / Docker Compose  |
|    - Vector DB (ChromaDB / FAISS):|   |    - GitHub Actions CI/CD     |
|      tách collection/index riêng  |   |    - Đánh giá Ragas tự động   |
|      cho từng mô hình Embedding   |   |      (Faithfulness, Answer    |
|      (ada-002, BGE-M3, PhoBERT)   |   |       Relevancy, Context      |
|                                   |   |       Precision/Recall)       |
|                                   |   |    - Vòng lặp Feedback Loop   |
+-----------------------------------+   +-------------------------------+