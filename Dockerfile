# Bước 1: build giao diện React
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# Tải ảnh và mô hình nhận diện khuôn mặt; tải không được thì trang tự lấy từ nguồn gốc.
RUN npm run anh
RUN npm run build

# Bước 2: máy chủ FastAPI phục vụ cả API lẫn giao diện đã build
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.lock .
RUN pip install --no-cache-dir --require-hashes -r requirements.lock
COPY app ./app
COPY init_db.py .
COPY --from=web /web/dist ./frontend/dist
RUN useradd --create-home appuser
USER appuser
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD ["python", "-c", "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\", 8000)}/api/health', timeout=4)"]
# WEB_CONCURRENCY là số tiến trình web, nên đặt bằng số nhân CPU. Các tiến trình chia nhau việc qua PostgreSQL:
# sự kiện trực tiếp đi bằng LISTEN/NOTIFY, việc nền chỉ chạy ở tiến trình giữ khoá, bộ đếm đăng nhập nằm trong database.
# Đứng sau proxy HTTPS của dịch vụ hosting thì đặt FORWARDED_ALLOW_IPS=*. Mặc định không tin header X-Forwarded-For,
# vì ai cũng giả được nó để né giới hạn tần suất.
# Giữ kết nối 75 giây, lâu hơn mức 60 giây thường gặp của proxy, để proxy không gửi vào kết nối vừa đóng.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --no-server-header --timeout-keep-alive 75 --backlog 2048"]
