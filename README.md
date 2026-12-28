# To-Do House — Web To-Do List Gamification (Full-Stack)

Ứng dụng web quản lý công việc kết hợp trò chơi hóa xây nhà (3 cấp độ nhà, 2 không gian **Bên ngoài / Bên trong** dựng bằng Modular Layered SVG, chống cày coin ảo 2 lớp, xác thực tài khoản public và nhắc việc email tự động lúc 21:00 giờ Việt Nam).

Chi tiết kiến trúc xem tại [work-flow.md](./work-flow.md).

## 1. Yêu cầu môi trường Local
* **Node.js 20+ (LTS)**
* **Docker Desktop** (chạy MySQL 8.0)

## 2. Chạy Local Development

### Bước 1: Tạo file `.env`
```bash
cp .env.example .env
cp .env.example server/.env
```
*(Chỉnh `EMAIL_PROVIDER=console` để xem link xác minh email / quên mật khẩu ngay trên terminal Backend khi chưa cấu hình SMTP).*

### Bước 2: Khởi chạy MySQL 8.0 bằng Docker
```bash
docker compose up -d
# (Tùy chọn) Mở thêm Adminer tại http://localhost:8080:
docker compose --profile tools up -d
```

### Bước 3: Cài đặt & Chạy Backend (`server/`)
```bash
cd server
npm install
npx prisma migrate dev --name init
npm run prisma:seed
npm run dev
```
* Chạy kiểm thử tự động: `npm test`
* Kiểm thử gửi email ngay: `npm run test:email you@example.com`

### Bước 4: Cài đặt & Chạy Frontend (`client/`)
```bash
cd client
npm install
npm run dev
```
Truy cập ứng dụng tại `http://localhost:5173` (Vite tự proxy `/api/*` sang `http://localhost:4000`).

## 3. Deploy Public (Vercel + Render/Railway + Managed MySQL)
1. **Managed MySQL:** Tạo database MySQL 8.0 và lấy `DATABASE_URL`.
2. **Backend (Render/Railway):**
   * Root Directory: `server` (hoặc dùng `server/Dockerfile`).
   * Thiết lập biến môi trường: `NODE_ENV=production`, `DATABASE_URL`, `CLIENT_URL`, `JWT_SECRET`, `CRON_SECRET`, `EMAIL_PROVIDER=resend` (hoặc `brevo`), `RESEND_API_KEY`, `EMAIL_FROM`.
   * Chạy `npx prisma migrate deploy` và `npm run prisma:seed`.
3. **Frontend (Vercel):**
   * Root Directory: `client`.
   * Cập nhật URL Backend trong `client/vercel.json` để proxy `/api/:path*` giữ cookie `HttpOnly; SameSite=Lax` chạy ổn định trên mọi trình duyệt kể cả Safari.
4. **Lịch nhắc việc 21:00 giờ VN:**
   * Thêm Secrets `BACKEND_URL` và `CRON_SECRET` vào GitHub Repository để kích hoạt workflow `.github/workflows/daily-alerts.yml` (hoặc cấu hình Render Cron / cron-job.org).
