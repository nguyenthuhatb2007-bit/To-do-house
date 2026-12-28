# WORK-FLOW & KẾ HOẠCH TRIỂN KHAI DỰ ÁN: WEB TO-DO LIST GAMIFICATION (FULL-STACK PUBLIC)

## 1. Tổng quan Dự án (Project Overview)

### 1.1. Mục tiêu & Phạm vi
Xây dựng ứng dụng web **public cho nhiều người dùng thực tế** kết hợp quản lý công việc cá nhân (To-Do List) và trò chơi hóa (Gamification - Mua nhà theo cấp độ & Trang trí Ngoại thất/Nội thất). Hệ thống có xác thực tài khoản an toàn (JWT `HttpOnly Cookie`, xác minh email, quên/đổi mật khẩu), cơ chế chống cày coin ảo (anti-farming) và nhắc nhở email tự động cho các công việc quan trọng bị bỏ sót.

* **Phạm vi v1:** Trải nghiệm riêng tư theo từng người dùng (chưa bao gồm Bảng xếp hạng công khai hay chia sẻ link nhà — tách sang v2 sau khi hệ thống vận hành ổn định).

### 1.2. Cơ chế nghiệp vụ cốt lõi (Core Business Logic)

#### A. Quản lý Công việc & Thưởng
* **Phân loại công việc (2 cấp độ ưu tiên):**
  1. `Công việc quan trọng` (`important`)
  2. `Công việc cần hoàn thành` (`normal`)
* **Khung thời gian (2 loại) & Thời hạn (`due_date`):**
  1. `Trong ngày` (`daily`) — `due_date` mặc định là **hôm nay** theo múi giờ `Asia/Ho_Chi_Minh`.
  2. `Trong tuần` (`weekly`) — `due_date` mặc định là **Chủ Nhật của tuần hiện tại** theo múi giờ `Asia/Ho_Chi_Minh`.
  * Công việc chưa hoàn thành vượt quá `due_date` được gắn nhãn **`Quá hạn`** nổi bật để người dùng xử lý hoặc xóa.
* **Hành vi hoàn thành (Soft-Complete):**
  * Tích chọn hoàn thành -> Task chạy hiệu ứng biến mất khỏi danh sách đang làm -> Lưu `completed_at`, `awarded_points`, `awarded_coins` trong DB (không xóa cứng để tránh mất dữ liệu) -> Cộng điểm & coin thực nhận (`1 điểm = 100 coin`) -> Hiện Toast kèm nút **Hoàn tác** (chỉ cho hoàn tác khi số coin hiện có vẫn đủ hoàn trả đúng `awarded_coins`).
  * Hỗ trợ **chỉnh sửa** tiêu đề, mức độ ưu tiên, khung thời gian của task chưa xong, **xóa** task tạo nhầm và xem lịch sử task đã hoàn thành.
* **Bảng quy đổi Điểm thưởng & Coin gốc:**

| Loại công việc | Khung thời gian | Điểm gốc | Coin quy đổi |
| :--- | :--- | :--- | :--- |
| **Công việc quan trọng** | Trong ngày (`daily`) | 2 điểm | 200 coin |
| **Công việc quan trọng** | Trong tuần (`weekly`) | 14 điểm | 1,400 coin |
| **Công việc cần hoàn thành** | Trong ngày (`daily`) | 1 điểm | 100 coin |
| **Công việc cần hoàn thành** | Trong tuần (`weekly`) | 7 điểm | 700 coin |

#### B. Cơ chế Chống Cày Coin Ảo (Anti-Farming — 2 Lớp)
1. **Khóa thời gian tối thiểu 5 phút:**
   * Nút Hoàn thành bị **khóa (disable)** kèm đếm ngược cho tới khi task đủ **5 phút** kể từ mốc `eligible_at` (kiểm tra cả ở Frontend lẫn Backend).
   * Nếu người dùng chỉnh sửa **nâng mức ưu tiên** (`normal -> important`) hoặc **nâng khung thời gian** (`daily -> weekly`), hệ thống tự động đặt lại `eligible_at = NOW()` để tính lại mốc 5 phút.
   * Người dùng vẫn có thể **xóa ngay** task nếu tạo nhầm.
2. **Trần thưởng theo chu kỳ (theo múi giờ `Asia/Ho_Chi_Minh`):**
   * Công việc `daily`: Tối đa **10 điểm / 1,000 coin mỗi ngày**.
   * Công việc `weekly`: Tối đa **28 điểm / 2,800 coin mỗi tuần** (theo tuần ISO Thứ 2 – Chủ Nhật).
   * Khi sắp chạm trần, phần thưởng được kẹp theo hạn mức còn lại (`min(basePoints, cap - usedPoints)`). Sau khi đạt trần, người dùng **vẫn tạo và hoàn thành công việc bình thường** nhưng nhận `+0 điểm / +0 coin` kèm thông báo rõ ràng.

#### C. Hệ thống Game Mua Nhà & Trang trí (2 Không gian)
* **Vai trò `total_points` & `coins`:**
  * `total_points`: Điểm tích lũy hiển thị cấp bậc người dùng và là **điều kiện mở khóa quyền mua cấp nhà cao hơn**.
  * `coins`: Đơn vị tiền tệ dùng để **mua nhà** và **mua vật phẩm trang trí** (nội thất & ngoại thất).
* **Trạng thái khởi đầu & 3 Cấp độ Nhà (Nhịp độ thử thách):**
  * User mới bắt đầu từ **đất trống (0 nhà)** — chưa được đặt đồ trang trí cho tới khi mua **Nhà Cấp 1**.
  * Khi sở hữu nhiều cấp nhà, user có thể chuyển đổi qua lại giữa các nhà đã mua; **kho đồ trang trí dùng chung** (mang sang nhà mới được) và **không bán lại đồ** (giữ vĩnh viễn, tự do đặt/tháo).

| Cấp độ | Tên ngôi nhà | Điều kiện mở khóa (`total_points`) | Giá mua (`coins`) | Đặc điểm slot trang trí |
| :--- | :--- | :--- | :--- | :--- |
| **Cấp 1** | **Nhà gỗ ấm cúng** | 10 điểm | 1,000 coin | Mở khóa 2 tab `Bên ngoài` & `Bên trong` với bộ slot cơ bản (sơn tường, 2 slot sân, tivi, bàn, rèm, 1 đèn, 1 cây trong nhà) |
| **Cấp 2** | **Nhà phố hiện đại** | 60 điểm | 5,000 coin | Kiểu dáng nhà phố 2 tầng, mở rộng thêm slot sân vườn, đèn, tiểu cảnh & nội thất |
| **Cấp 3** | **Biệt thự sân vườn** | 150 điểm | 15,000 coin | Kiểu dáng biệt thự cao cấp, mở khóa toàn bộ slot (gồm cả ao cá Koi & tối đa vị trí nội/ngoại thất) |

* **Phân loại Vật phẩm Trang trí (2 Tab + Hỗ trợ mua nhiều số lượng):**
  * **Tab `Bên ngoài` (`exterior`):** Màu sơn tường, cây cối, hoa sân vườn, đèn ngoài trời, hàng rào, ao cá Koi...
  * **Tab `Bên trong` (`interior`):** Tivi, bàn phòng khách, rèm cửa sổ, đèn trang trí, cây cảnh trong nhà, tranh treo tường...
  * **Quy tắc sở hữu:**
    * Vật phẩm **duy nhất (`is_stackable = false`)**: Sơn tường, tivi, bàn phòng khách, rèm cửa sổ... (chỉ mua tối đa 1 lần).
    * Vật phẩm **mua nhiều (`is_stackable = true`)**: Cây cối, chậu hoa, đèn... (lưu `quantity` trong kho, cho phép đặt nhiều bản sao cùng lúc vào nhiều slot khác nhau miễn là `số lượng đang đặt <= quantity`).
* **Phân tầng giá Vật phẩm Cửa hàng (Shop Economy):**
  * **Tier 1 (Khởi đầu — 150–400 coin):** Bụi hoa, chậu cây nhỏ, rèm cơ bản, màu sơn pastel.
  * **Tier 2 (Trung cấp — 600–1,500 coin):** Đèn đứng, bàn phòng khách, cây sồi, sơn tường cao cấp, rèm lụa.
  * **Tier 3 (Cao cấp — 2,000–4,000 coin):** Tivi thông minh, ao cá Koi, tiểu cảnh non bộ, đèn chùm cao cấp.

#### D. Cơ chế Cảnh báo Email tự động
* Chạy vào **21:00 hàng ngày** theo múi giờ `Asia/Ho_Chi_Minh`:
  * **Mọi ngày:** Quét tất cả user đã xác minh email (`email_verified_at IS NOT NULL`) và bật `email_alerts_enabled = TRUE` còn `Công việc quan trọng` trong `ngày` chưa xong -> Gửi email nhắc nhở.
  * **Riêng Thứ 5 lúc 21:00 (trước 2 ngày cuối tuần):** Quét thêm `Công việc quan trọng` trong `tuần` chưa xong và **gộp chung vào 1 email duy nhất** gồm 2 phần tách bạch (Việc quan trọng ngày & Việc quan trọng tuần).

---

## 2. Kiến trúc Công nghệ, Hạ tầng Deploy & Cấu trúc Thư mục

### 2.1. Tech Stack tinh gọn
* **Frontend:** React + Vite + TypeScript + Tailwind CSS + React Router + **Three.js** (`three`, `@types/three`).
  * Native `fetch` wrapper gọn nhẹ (tự gắn `credentials: 'include'`, chuẩn hóa lỗi & xử lý `401`), không cần thêm `Axios`.
  * Tab **Công việc** chia 2 cột: danh sách công việc gọn bên trái (kèm nút **Chọn time-line**) đồng bộ trực tiếp với **Calendar tuần theo khung giờ** bên phải (đỏ cho `Quan trọng`, xanh dương cho `Cần hoàn thành`).
  * Tab **Ngôi nhà** dựng bằng **Three.js 3D Low-Poly / Stylized** (thuần code, không phụ thuộc `.glb` ngoài) có chu kỳ ánh sáng Ngày/Đêm theo giờ Việt Nam thực (`05:00–18:59` Ngày, `19:00–04:59` Đêm).
* **Backend:** Node.js + Express + TypeScript.
  * Validate dữ liệu đầu vào tại mọi endpoint bằng `zod`.
  * Chống brute-force & spam email bằng `express-rate-limit`.
* **Auth & Security:** `bcryptjs` (salt rounds = 10, mật khẩu `8–72` ký tự), `jsonwebtoken` lưu trong **`HttpOnly; SameSite=Lax` Cookie**, token xác minh email & đặt lại mật khẩu lưu dạng **SHA-256 hash** có thời hạn.
* **Database & ORM:** **MySQL 8.0** (local chạy qua Docker Compose; production dùng Managed MySQL) + **Prisma ORM**.
* **Email Provider linh hoạt (`EmailService`):**
  * Local / Dev: **Gmail SMTP** (App Password) hoặc **Console Preview** (in nội dung/link ra log khi chưa cấu hình SMTP).
  * Production: **Resend hoặc Brevo** (tránh giới hạn 500 mail/ngày và tránh bị Google khóa tài khoản Gmail cá nhân khi gửi xác minh email + quên mật khẩu + cron nhắc việc).
* **Kiểm thử tự động:** `node --test` tích hợp sẵn của Node.js.

### 2.2. Kiến trúc Deploy Public (PaaS Tách rời)
* **Frontend:** Deploy trên **Vercel**, cấu hình **`vercel.json` Rewrites (`/api/:path*` -> `<BACKEND_URL>/api/:path*`)** (hoặc dùng chung custom domain `app.domain.com` + `api.domain.com`) để mọi yêu cầu đều là **same-origin / same-site** -> `HttpOnly; SameSite=Lax; Secure` Cookie hoạt động ổn định 100% trên cả Chrome lẫn Safari mobile.
* **Backend:** Deploy trên **Render hoặc Railway** kết nối tới **Managed MySQL** (Aiven / Railway MySQL / PlanetScale).
* **Cronjob không phụ thuộc server sleep:** Expose endpoint nội bộ `POST /api/internal/cron/daily-alerts` bảo vệ bằng header `Authorization: Bearer <CRON_SECRET>` (so sánh constant-time), được kích hoạt lúc `21:00 Asia/Ho_Chi_Minh` từ **GitHub Actions Schedule / Render Cron Job / cron-job.org**. Ở môi trường local dev có thể bật tùy chọn `ENABLE_LOCAL_CRON=true` dùng `node-cron`.

### 2.3. Cấu trúc thư mục Monorepo
```text
To-do-list/
├── docker-compose.yml         # MySQL 8.0 + Adminer (profile tools) cho local dev
├── .env.example
├── work-flow.md
├── server/                    # Express + TypeScript + Prisma
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── seed.ts            # Seed 3 house_tiers & danh sách shop_items (exterior/interior)
│   ├── src/
│   │   ├── index.ts
│   │   ├── middleware/        # auth, verifiedGuard, validate (zod), rateLimit, errorHandler
│   │   ├── routes/            # health, auth, users, tasks, shop, house, internalCron
│   │   ├── services/          # reward, email (Gmail/Resend/Console), alertJob
│   │   └── lib/               # prisma, tokenHash, htmlEscape, dateTz
│   └── tests/                 # Bộ test tự động (node --test)
└── client/                    # Vite + React + TypeScript + Tailwind CSS
    ├── vercel.json            # Proxy rewrites /api/* -> Backend URL
    └── src/
        ├── api/               # fetch wrapper + typed endpoints
        ├── context/           # AuthContext
        ├── pages/             # Login, Register, VerifyEmail, ForgotPassword, ResetPassword, TodoPage, HousePage, SettingsPage
        └── components/        # Navbar, TaskCard, TaskForm, HouseCanvas (Exterior/Interior SVG), ShopDrawer
```

---

## 3. Luồng Hoạt động Toàn hệ thống (System Work-Flows)

### 3.1. Luồng Xác thực Public (Register, Verify Email, Login, Reset/Change Password)
1. **Đăng ký (`POST /api/auth/register`):**
   * Rate-limit chống tạo tài khoản hàng loạt.
   * Validate mọi định dạng email hợp lệ (`trim().toLowerCase()`), mật khẩu `8–72` ký tự, `display_name` tùy chọn (mặc định phần trước `@`).
   * Lưu user với `email_verified_at = NULL`, `active_house_id = NULL`, `total_points = 0`, `coins = 0`.
   * Sinh token ngẫu nhiên 32 byte, lưu **SHA-256 hash** vào bảng `auth_tokens` (`type = 'verify_email'`, hết hạn sau 24 giờ) và gửi link kích hoạt qua `EmailService`.
2. **Xác minh Email (`POST /api/auth/verify-email` & `POST /api/auth/resend-verification`):**
   * Kiểm tra hash của token còn hạn và `used_at IS NULL` -> trong Transaction cập nhật `users.email_verified_at = NOW()` và `auth_tokens.used_at = NOW()`.
   * Hỗ trợ gửi lại email kích hoạt có rate-limit (tối đa 1 lần / 60 giây).
3. **Đăng nhập (`POST /api/auth/login`):**
   * Rate-limit chống brute-force; so sánh `bcrypt.compare()`.
   * Sai email hoặc sai mật khẩu -> trả về 1 thông báo chung `"Email hoặc mật khẩu không chính xác"` (chống dò tài khoản).
   * Nếu `email_verified_at IS NULL` -> trả `403 EMAIL_NOT_VERIFIED` kèm hướng dẫn gửi lại mail xác minh (không cấp phiên đăng nhập cho tài khoản chưa xác minh).
   * Hợp lệ -> Set Cookie `httpOnly: true`, `sameSite: 'lax'`, `secure: process.env.NODE_ENV === 'production'`, `maxAge: 7 ngày`.
4. **Quên mật khẩu & Đặt lại mật khẩu (`POST /api/auth/forgot-password`, `POST /api/auth/reset-password`):**
   * `forgot-password`: Luôn trả về `200` chung chung (không tiết lộ email có tồn tại hay không); nếu email tồn tại thì tạo token `reset_password` (hết hạn 30 phút, vô hiệu hóa token reset cũ chưa dùng) và gửi link đặt lại.
   * `reset-password`: Xác thực token, cập nhật `password_hash` mới, đánh dấu `used_at = NOW()`.
5. **Đổi mật khẩu (`POST /api/users/me/change-password`) & Đăng xuất (`POST /api/auth/logout`):**
   * Đổi mật khẩu yêu cầu xác nhận mật khẩu hiện tại trước khi hash mật khẩu mới.
   * Đăng xuất xóa `HttpOnly Cookie` phía server.

### 3.2. Luồng Công việc, Anti-Farming & Tính thưởng (Task & Reward Flow)
1. **Tạo & Sửa Task:**
   * `POST /api/tasks`: Gán `due_date` theo `Asia/Ho_Chi_Minh`, `eligible_at = NOW()`.
   * `PATCH /api/tasks/:id`: Chỉ sửa được task chưa hoàn thành của chính user. Nếu `priority` tăng (`normal -> important`) hoặc `timeframe` tăng (`daily -> weekly`), tự động cập nhật `eligible_at = NOW()` (reset bộ đếm khóa 5 phút).
2. **Hoàn thành Task (`POST /api/tasks/:id/complete`) — Transaction chống Race Condition & Áp trần:**
   * Thực hiện trong **Database Transaction**:
     1. Khóa dòng user: `SELECT id, total_points, coins FROM users WHERE id = ? FOR UPDATE` (tuần tự hóa mọi thay đổi điểm/coin/trần của riêng user đó).
     2. Đọc task thuộc `user_id` và `completed_at IS NULL` (không có -> `404`/`409`).
     3. Kiểm tra khóa 5 phút: nếu `NOW() < eligible_at + 5 phút` -> Rollback và trả `422 TASK_TOO_NEW` kèm số giây còn lại.
     4. Tính tổng `awarded_points` đã nhận trong ngày hôm nay (nếu `daily`) hoặc tuần ISO hiện tại (nếu `weekly`) theo giờ `Asia/Ho_Chi_Minh`.
     5. Tính điểm/coin thực nhận sau khi áp trần:
        * `cap = timeframe === 'daily' ? 10 : 28`
        * `awardedPoints = Math.min(basePoints, Math.max(0, cap - usedPoints))`
        * `awardedCoins = awardedPoints * 100`
     6. Cập nhật task: `completed_at = NOW()`, `completed_date_vn = todayVN`, `awarded_points`, `awarded_coins`.
     7. Nếu `awardedPoints > 0`: cập nhật `users.total_points += awardedPoints`, `users.coins += awardedCoins`.
   * Trả về `{ awardedPoints, awardedCoins, capReached, totalPoints, coins }`.
3. **Hoàn tác Task (`POST /api/tasks/:id/uncomplete`):**
   * Trong Transaction (có khóa dòng user `FOR UPDATE`):
     1. Kiểm tra task thuộc `user_id` và `completed_at IS NOT NULL`.
     2. Kiểm tra `user.coins >= task.awarded_coins` (nếu đã tiêu coin thưởng -> `409 INSUFFICIENT_COINS_TO_UNDO`).
     3. Trừ lại đúng `awarded_points` và `awarded_coins` trên `users` (tự động giải phóng lại hạn mức trần ngày/tuần!).
     4. Đặt lại `completed_at = NULL, completed_date_vn = NULL, awarded_points = 0, awarded_coins = 0`.

### 3.3. Luồng Cảnh báo Email tự động (Idempotent Cron Flow)
1. **Trigger:** Endpoint `POST /api/internal/cron/daily-alerts` (kiểm tra `CRON_SECRET` bằng `crypto.timingSafeEqual`) gọi lúc `21:00 Asia/Ho_Chi_Minh` (và dùng chung hàm dịch vụ nếu bật `node-cron` ở local).
2. **Truy vấn & Gom nhóm:**
   * Lấy `todayVN` (`YYYY-MM-DD`) và `dayOfWeekVN` theo `Asia/Ho_Chi_Minh`.
   * Chọn user có `email_verified_at IS NOT NULL`, `email_alerts_enabled = TRUE` và `(last_alert_sent_date IS NULL OR last_alert_sent_date < todayVN)`.
   * Lấy task `priority = 'important'`, `completed_at IS NULL` với `timeframe = 'daily'` (và thêm `timeframe = 'weekly'` nếu là Thứ 5).
3. **Gửi Email chịu lỗi & An toàn HTML:**
   * **HTML-escape** toàn bộ `display_name` và `task.title` trước khi nhúng vào template.
   * Phân rõ việc hôm nay / quá hạn / việc tuần (Thứ 5) kèm link trực tiếp về web.
   * Gửi lần lượt từng user trong `try/catch` riêng -> thành công thì cập nhật `last_alert_sent_date = todayVN`; lỗi ở 1 user không làm gián đoạn các user khác.

### 3.4. Luồng Mua Nhà, Mua Vật phẩm & Trang trí 2 Không gian
1. **Mua Nhà (`POST /api/house/buy/:tierId`):**
   * Trong Transaction (khóa dòng user `FOR UPDATE`):
     1. Lấy thông tin `house_tiers` theo `tierId`.
     2. Kiểm tra user chưa sở hữu cấp nhà này (`user_houses`).
     3. Kiểm tra `user.total_points >= tier.required_points` (thiếu điểm -> `403 POINTS_REQUIRED`) và `user.coins >= tier.price_coins` (thiếu coin -> `400 INSUFFICIENT_COINS`).
     4. Trừ `coins`, thêm vào `user_houses`; tự động đặt `users.active_house_id = tier.id` (người dùng chuyển sang nhà mới mua ngay).
2. **Chuyển đổi giữa các Nhà đã sở hữu (`PUT /api/house/active`):**
   * Xác minh user sở hữu `houseTierId` trong `user_houses`.
   * Cập nhật `users.active_house_id = houseTierId`.
   * Tự động tháo các bản ghi trong `house_placements` có `slot_key` không thuộc `unlocked_slots` của cấp nhà mới chọn (giúp vật phẩm dư trở lại kho sẵn dùng, không bị kẹt ở slot ẩn).
3. **Mua Vật phẩm Trang trí (`POST /api/shop/buy/:itemId`):**
   * Trong Transaction (khóa dòng user `FOR UPDATE`):
     1. Kiểm tra `user.active_house_id !== NULL` (phải sở hữu ít nhất Nhà Cấp 1 mới mở khóa mua vật phẩm trang trí; nếu chưa -> `403 HOUSE_REQUIRED`).
     2. Lấy `shop_items` theo `itemId` và kiểm tra `user.coins >= item.price_coins`.
     3. Kiểm tra `user_inventory (user_id, item_id)`:
        * Nếu `item.is_stackable === false` và đã có bản ghi -> `409 ALREADY_OWNED`.
        * Nếu `item.is_stackable === true` và đã có -> tăng `quantity = quantity + 1`; chưa có -> chèn mới `quantity = 1`.
     4. Trừ `users.coins -= item.price_coins`.
4. **Đặt / Tháo Vật phẩm (`PUT /api/house/placements`):**
   * Nhận `{ zone: 'exterior' | 'interior', slotKey: string, itemId: number | null }` (`itemId: null` để tháo đồ khỏi slot).
   * Trong Transaction (khóa dòng user `FOR UPDATE`):
     1. Kiểm tra user đã có nhà (`active_house_id !== NULL`) và `slotKey` nằm trong `unlocked_slots` của ngôi nhà hiện tại.
     2. Nếu `itemId === null`: xóa bản ghi ở `house_placements` tại `(user_id, zone, slotKey)`.
     3. Nếu đặt `itemId`:
        * Xác minh `item.zone === zone` và `slotKey` khớp `item.slot_type`.
        * Đếm số lượng đang sở hữu `ownedQty` trong `user_inventory` và số lượng đang đặt `placedQty` trong `house_placements` (không tính chính `slotKey` hiện tại nếu đang đặt cùng item).
        * Yêu cầu `placedQty < ownedQty` (nếu hết đồ trong kho -> `409 NO_AVAILABLE_QUANTITY`).
        * Thực hiện `UPSERT` vào `house_placements (user_id, zone, slot_key, item_id)` (tự động thay thế vật phẩm cũ đang chiếm đúng slot đó).

---

## 4. Thiết kế Cơ sở dữ liệu (MySQL Database Schema)

### 4.1. Cấu hình Docker cho Local Dev (`docker-compose.yml`)
* Image `mysql:8.0`, đọc biến nhạy cảm từ `.env` (có `.env.example` trong repo).
* `TZ=Asia/Ho_Chi_Minh`, volume `mysql_data:/var/lib/mysql`, bind cục bộ `127.0.0.1:3306:3306`.
* Cấu hình `healthcheck` (`mysqladmin ping -h localhost`).
* Dịch vụ `adminer` đặt trong `profiles: ["tools"]`.

### 4.2. Chi tiết 8 Bảng Dữ liệu
1. **`users`**
   * `id` (INT, PK, Auto Increment)
   * `email` (VARCHAR(255), UNIQUE, NOT NULL)
   * `display_name` (VARCHAR(100), NOT NULL)
   * `password_hash` (VARCHAR(255), NOT NULL)
   * `email_verified_at` (TIMESTAMP, NULLABLE)
   * `total_points` (INT, NOT NULL, DEFAULT 0)
   * `coins` (INT, NOT NULL, DEFAULT 0)
   * `active_house_id` (INT, FK -> `house_tiers.id`, NULLABLE)
   * `email_alerts_enabled` (BOOLEAN, NOT NULL, DEFAULT TRUE)
   * `last_alert_sent_date` (DATE, NULLABLE)
   * `created_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)
2. **`auth_tokens`** *(Dùng chung cho Xác minh Email & Đặt lại Mật khẩu)*
   * `id` (INT, PK, Auto Increment)
   * `user_id` (INT, FK -> `users.id`, ON DELETE CASCADE)
   * `type` (ENUM('verify_email', 'reset_password'), NOT NULL)
   * `token_hash` (CHAR(64), UNIQUE, NOT NULL)
   * `expires_at` (TIMESTAMP, NOT NULL)
   * `used_at` (TIMESTAMP, NULLABLE)
   * `created_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)
   * **Index:** `idx_auth_tokens_user_type (user_id, type)`
3. **`tasks`**
   * `id` (INT, PK, Auto Increment)
   * `user_id` (INT, FK -> `users.id`, ON DELETE CASCADE)
   * `title` (VARCHAR(255), NOT NULL)
   * `priority` (ENUM('important', 'normal'), NOT NULL)
   * `timeframe` (ENUM('daily', 'weekly'), NOT NULL)
   * `due_date` (DATE, NOT NULL)
   * `eligible_at` (TIMESTAMP, NOT NULL, DEFAULT CURRENT_TIMESTAMP)
   * `completed_at` (TIMESTAMP, NULLABLE)
   * `completed_date_vn` (DATE, NULLABLE)
   * `awarded_points` (INT, NOT NULL, DEFAULT 0)
   * `awarded_coins` (INT, NOT NULL, DEFAULT 0)
   * `created_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)
   * **Indexes:**
     * `idx_tasks_user_active (user_id, completed_at, timeframe)`
     * `idx_tasks_cap (user_id, timeframe, completed_date_vn)`
     * `idx_tasks_cron (priority, timeframe, completed_at, user_id)`
4. **`house_tiers`** *(Seed sẵn 3 cấp độ nhà)*
   * `id` (INT, PK, Auto Increment)
   * `level` (INT, UNIQUE, NOT NULL) — `1`, `2`, `3`
   * `code` (VARCHAR(50), UNIQUE, NOT NULL) — `house_wood`, `house_modern`, `house_villa`
   * `name` (VARCHAR(100), NOT NULL)
   * `required_points` (INT, NOT NULL) — `10`, `60`, `150`
   * `price_coins` (INT, NOT NULL) — `1000`, `5000`, `15000`
   * `unlocked_slots` (JSON, NOT NULL) — cấu hình danh sách slot hợp lệ cho 2 tab `exterior` & `interior`
5. **`user_houses`** *(Các cấp độ nhà user đã mua)*
   * `id` (INT, PK, Auto Increment)
   * `user_id` (INT, FK -> `users.id`, ON DELETE CASCADE)
   * `house_tier_id` (INT, FK -> `house_tiers.id`)
   * `purchased_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)
   * **Constraint:** `UNIQUE KEY uq_user_house (user_id, house_tier_id)`
6. **`shop_items`** *(Vật phẩm ngoại thất & nội thất)*
   * `id` (INT, PK, Auto Increment)
   * `code` (VARCHAR(50), UNIQUE, NOT NULL) — *vd: `paint_sky`, `tree_oak`, `tv_smart`, `table_living`, `curtain_linen`, `lamp_warm`*
   * `name` (VARCHAR(100), NOT NULL)
   * `zone` (ENUM('exterior', 'interior'), NOT NULL)
   * `category` (ENUM('paint', 'tree', 'water', 'decor', 'furniture', 'lighting', 'curtain'), NOT NULL)
   * `price_coins` (INT, NOT NULL)
   * `is_stackable` (BOOLEAN, NOT NULL, DEFAULT FALSE)
   * `slot_type` (VARCHAR(50), NOT NULL) — *vd: `wall`, `yard`, `water_area`, `tv_spot`, `table_spot`, `window`, `lamp_spot`, `indoor_plant`*
   * `visual_value` (VARCHAR(255), NOT NULL) — mã màu hex hoặc key component SVG
7. **`user_inventory`** *(Kho đồ dùng chung — hỗ trợ số lượng)*
   * `id` (INT, PK, Auto Increment)
   * `user_id` (INT, FK -> `users.id`, ON DELETE CASCADE)
   * `item_id` (INT, FK -> `shop_items.id`)
   * `quantity` (INT, NOT NULL, DEFAULT 1)
   * `updated_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)
   * **Constraint:** `UNIQUE KEY uq_user_item (user_id, item_id)`
8. **`house_placements`** *(Vị trí vật phẩm đang đặt trên nhà)*
   * `id` (INT, PK, Auto Increment)
   * `user_id` (INT, FK -> `users.id`, ON DELETE CASCADE)
   * `zone` (ENUM('exterior', 'interior'), NOT NULL)
   * `slot_key` (VARCHAR(50), NOT NULL) — *vd: `ext_wall`, `ext_yard_1`, `ext_yard_2`, `ext_water`, `int_tv`, `int_table`, `int_curtain`, `int_lamp_1`, `int_plant_1`*
   * `item_id` (INT, FK -> `shop_items.id`)
   * `placed_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)
   * **Constraint & Index:**
     * `UNIQUE KEY uq_user_slot (user_id, zone, slot_key)` — tối đa 1 vật phẩm (hoặc 1 màu sơn) trên mỗi slot
     * `INDEX idx_placements_user_item (user_id, item_id)` — đếm nhanh số bản sao đang dùng

---

## 5. Hợp đồng API Chuẩn hóa (API Contract)

| Nhóm | Method & Endpoint | Chức năng chính |
| :--- | :--- | :--- |
| **System** | `GET /api/health` | Kiểm tra server & kết nối MySQL. |
| **Internal** | `POST /api/internal/cron/daily-alerts` | Kích hoạt quét & gửi email nhắc việc 21:00 (yêu cầu `CRON_SECRET`). |
| **Auth** | `POST /api/auth/register` | Đăng ký mới, tạo token xác minh & gửi email kích hoạt. |
| **Auth** | `POST /api/auth/verify-email` | Xác minh email qua token kích hoạt. |
| **Auth** | `POST /api/auth/resend-verification` | Gửi lại email xác minh (có rate-limit). |
| **Auth** | `POST /api/auth/login` | Đăng nhập (chỉ cho tài khoản đã xác minh), set `HttpOnly Cookie`. |
| **Auth** | `POST /api/auth/logout` | Xóa `HttpOnly Cookie`. |
| **Auth** | `POST /api/auth/forgot-password` | Gửi email chứa link đặt lại mật khẩu. |
| **Auth** | `POST /api/auth/reset-password` | Đặt mật khẩu mới bằng reset token. |
| **Profile** | `GET /api/auth/me` | Lấy thông tin user, `totalPoints`, `coins`, hạn mức trần còn lại hôm nay/tuần này, `activeHouse`. |
| **Profile** | `PATCH /api/users/me` | Cập nhật `displayName` và bật/tắt `emailAlertsEnabled`. |
| **Profile** | `POST /api/users/me/change-password` | Đổi mật khẩu (xác thực mật khẩu cũ). |
| **Tasks** | `GET /api/tasks?status=active` | Danh sách task đang làm (`active`) kèm thời gian còn lại nếu `< 5 phút`, hoặc lịch sử (`completed`). |
| **Tasks** | `POST /api/tasks` | Tạo task mới (`title`, `priority`, `timeframe`, optional `dueDate`). |
| **Tasks** | `PATCH /api/tasks/:id` | Chỉnh sửa task chưa xong (nâng ưu tiên/khung giờ sẽ reset mốc 5 phút). |
| **Tasks** | `DELETE /api/tasks/:id` | Xóa task chưa làm (không cộng điểm). |
| **Tasks** | `POST /api/tasks/:id/complete` | Hoàn thành task (kiểm tra khóa 5 phút + áp trần ngày/tuần trong Transaction). |
| **Tasks** | `POST /api/tasks/:id/uncomplete` | Hoàn tác task vừa hoàn thành (hoàn trả đúng `awarded_points`/`awarded_coins` nếu đủ coin). |
| **House** | `GET /api/house` | Lấy danh sách 3 cấp nhà (trạng thái khóa/đã mua/đang chọn), bố trí 2 tab `exterior`/`interior` & kho đồ kèm số lượng còn lại. |
| **House** | `POST /api/house/buy/:tierId` | Mua cấp độ nhà mới (kiểm tra `total_points` & `coins` trong Transaction). |
| **House** | `PUT /api/house/active` | Chuyển đổi ngôi nhà đang hiển thị giữa các cấp nhà đã sở hữu. |
| **House** | `PUT /api/house/placements` | Đặt hoặc tháo vật phẩm tại 1 slot (`{ zone, slotKey, itemId: number \| null }`). |
| **Shop** | `GET /api/shop?zone=exterior\|interior` | Danh sách vật phẩm theo khu vực & danh mục kèm số lượng đã sở hữu (`ownedQuantity`). |
| **Shop** | `POST /api/shop/buy/:itemId` | Mua vật phẩm (yêu cầu đã có Nhà Cấp 1; tăng `quantity` nếu `is_stackable`). |

---

## 6. Thiết kế Giao diện, Game Xây Nhà 3D & Calendar (UI/UX & Accessibility)

* **Game Xây Nhà 3D (Three.js Low-Poly Procedural):**
  * **Mảnh đất trống (`active_house_id === null`):** Mảnh đất cỏ 3D kèm bảng gỗ & thanh tiến trình hướng tới Nhà Cấp 1 (`10 điểm` & `1,000 coin`), nút *"Mở cửa vào nhà"* bị khóa đến khi mua Nhà Cấp 1.
  * **Chuyển cảnh Mở cửa (`Bên ngoài` <-> `Bên trong`):** Nút **"Mở cửa vào nhà"** / **"Mở cửa ra ngoài"** (hoặc click trực tiếp cánh cửa 3D) chạy hoạt ảnh cửa xoay mở + camera lướt qua cửa (~0.85s).
  * **Camera & Điều khiển:**
    * **Bên ngoài:** Orbit Camera xoay 360° quanh ngôi nhà + nhìn lên/xuống + **cuộn chuột để Zoom**.
    * **Bên trong:** First-Person Look đứng giữa phòng khách 4 tường xoay 360° + nhìn lên/xuống.
    * **2 cách xoay:** 4 phím mũi tên (`← ↑ ↓ →`) **và** nút **"Xoay bằng chuột"** (Pointer Lock — click lần nữa hoặc bấm `Esc` để tắt), kèm nút **"Góc nhìn mặc định"**.
  * **Chọn vị trí trang trí trực tiếp trong 3D:** Click trực tiếp lên tường/vật phẩm/vòng sáng vị trí trong khung 3D (kèm tooltip khi rê chuột) để mở bảng đặt/tháo đồ bên phải — không cần thanh chip rườm rà phía dưới.
  * **Chu kỳ ánh sáng Ngày / Đêm theo giờ Việt Nam thực (`Asia/Ho_Chi_Minh`):** Ban ngày (`05:00–18:59`) trời xanh có mây, nắng ấm đổ bóng mềm; Ban đêm (`19:00–04:59`) trời sao & mặt trăng, cửa sổ hắt sáng ấm, các đèn sân vườn & đèn phòng khách phát sáng rực rỡ.
* **Giao diện To-Do List + Calendar Tuần & Phản hồi Anti-Farming:**
  * Bố cục 2 cột: danh sách công việc thu gọn bên trái (kèm thanh hạn mức ngày/tuần, đếm ngược khóa 5 phút và nút **Chọn time-line**) đồng bộ tức thì với **Calendar tuần theo khung giờ** bên phải (`Quan trọng` khung đỏ, `Cần hoàn thành` khung xanh dương).
* **Responsive & Accessibility:**
  * Mobile-first: cột `Trong ngày` / `Trong tuần` chuyển thành Tab trên màn hình nhỏ; SVG 2 tab tự co giãn giữ chuẩn tọa độ.
  * Không chỉ dùng màu sắc để phân biệt `Công việc quan trọng` — luôn kèm biểu tượng + nhãn chữ (`★ Quan trọng`).
  * Hỗ trợ thao tác bàn phím (`Esc` đóng Shop/Modal), `aria-label` đầy đủ, trạng thái Loading / Empty / Error rõ ràng.

---

## 7. Lộ trình Triển khai Chi tiết (Implementation Work-Plan - 6 Giai đoạn)

### Phase 1: Hạ tầng Local Docker, Database Schema & Khởi tạo Source Code (Tuần 1)
* [ ] Cài đặt môi trường local (Node.js LTS, Docker Desktop); tạo `docker-compose.yml` (MySQL 8.0 + `healthcheck` + `127.0.0.1:3306` + Adminer profile `tools`) và `.env.example`.
* [ ] Khởi tạo Backend (`server/`: Express + TypeScript + Prisma + Zod) và API `GET /api/health`.
* [ ] Viết `schema.prisma` đầy đủ 8 bảng, chạy Migration và viết `seed.ts` nạp **3 cấp độ nhà (`house_tiers`)** cùng bộ **vật phẩm ngoại thất & nội thất (`shop_items`)**.
* [ ] Khởi tạo Frontend (`client/`: Vite + React + TypeScript + Tailwind CSS + React Router), cấu hình `vercel.json` rewrites và `fetch` API wrapper.

### Phase 2: Hệ thống Tài khoản Public & Bảo mật Email (Tuần 2)
* [ ] **Backend:**
  * Xây dựng `EmailService` trừu tượng (hỗ trợ Console Preview / Gmail SMTP / Resend hoặc Brevo qua `.env`).
  * Viết đầy đủ Auth & Profile API: `register`, `verify-email`, `resend-verification`, `login`, `logout`, `forgot-password`, `reset-password`, `auth/me`, `users/me`, `change-password`.
  * Viết `authMiddleware`, `zod` schemas, `express-rate-limit` và CORS cấu hình theo `CLIENT_URL`.
* [ ] **Frontend:**
  * Xây dựng các trang `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/settings`.
  * Xây dựng `AuthContext` và `ProtectedRoute`.

### Phase 3: Core To-Do List, Anti-Farming & Cơ chế Điểm/Coin (Tuần 3)
* [ ] **Backend:**
  * Viết CRUD Tasks (`GET`, `POST`, `PATCH` có reset `eligible_at` khi nâng ưu tiên/khung giờ, `DELETE`).
  * Viết `POST /api/tasks/:id/complete` (Transaction khóa user `FOR UPDATE`, kiểm tra khóa 5 phút, áp trần 10 điểm/ngày & 28 điểm/tuần) và `POST /api/tasks/:id/uncomplete`.
* [ ] **Frontend:**
  * Xây dựng `Navbar` (tên user, cấp bậc/`total_points`, số `coins`, chuyển trang Nhà/Cài đặt, đăng xuất).
  * Xây dựng `TodoPage` phân tách `Trong ngày` / `Trong tuần`, thanh hạn mức thưởng ngày/tuần, đếm ngược khóa 5 phút, nhãn `★ Quan trọng` & `Quá hạn`, Toast hoàn thành kèm nút Hoàn tác.

### Phase 4: Hệ thống Nhắc việc Email tự động tương thích PaaS (Tuần 4 - Nửa đầu)
* [ ] Viết mẫu HTML email nhắc việc có `escapeHtml`, phân rõ việc ngày / việc quá hạn / việc tuần (Thứ 5) và link mở nhanh web app.
* [ ] Viết `alertJob` và endpoint `POST /api/internal/cron/daily-alerts` bảo vệ bằng `CRON_SECRET`, chống gửi trùng bằng `last_alert_sent_date`, tách `try/catch` từng user; bật tùy chọn `node-cron` khi dev local.
* [ ] Viết script CLI (`npm run test:email`) kiểm thử gửi email thực tế ngay lập tức.

### Phase 5: Hệ thống 3 Cấp độ Nhà, Cửa hàng & Game SVG 2 Tab (Tuần 4 - Nửa cuối & Tuần 5)
* [ ] **Backend:**
  * Viết API Nhà: `GET /api/house`, `POST /api/house/buy/:tierId`, `PUT /api/house/active` (tự tháo slot không hỗ trợ khi đổi sang nhà cấp thấp hơn), `PUT /api/house/placements` (kiểm tra `placedQty < ownedQty` cho đồ mua nhiều).
  * Viết API Shop: `GET /api/shop`, `POST /api/shop/buy/:itemId` (khóa mua nếu chưa có Nhà Cấp 1, tăng `quantity` cho `is_stackable`).
* [ ] **Frontend:**
  * Xây dựng `HouseCanvas` dạng Modular Layered SVG có 3 trạng thái: Đất trống (kèm thanh tiến trình mở Nhà Cấp 1), Tab `Bên ngoài` (3 kiểu dáng nhà + màu sơn + sân vườn) và Tab `Bên trong` (phòng khách với tivi, bàn, rèm, đèn, cây cảnh).
  * Xây dựng `ShopDrawer` có tab phân loại Ngoại thất / Nội thất / Mua Nhà, hiển thị số lượng đang sở hữu & còn lại, cho phép đặt/tháo trực tiếp vào từng slot.

### Phase 6: Kiểm thử toàn diện & Deploy Public lên PaaS (Tuần 6)
* [ ] **Kiểm thử tự động (`node --test`):**
  * Unit test: bảng tính thưởng, thuật toán kẹp trần 10đ/ngày & 28đ/tuần, tính ngày giờ VN (`Asia/Ho_Chi_Minh`), `escapeHtml`, băm token.
  * Integration test: xác minh email & chặn login khi chưa xác minh, khóa 5 phút & reset mốc khi sửa task, gửi song song 2 request `complete` / `buy` / `placements` xác nhận không vượt trần/không âm tiền/không đặt vượt `quantity`, kiểm tra endpoint cron với `CRON_SECRET` sai/đúng & idempotency.
* [ ] **Deploy Public:**
  * Tạo Managed MySQL -> chạy `prisma migrate deploy` & `seed`.
  * Deploy Backend lên Render/Railway (cấu hình biến môi trường Production, `EmailService` Resend/Brevo, `CRON_SECRET`).
  * Deploy Frontend lên Vercel (bật Rewrites `/api/*` -> Backend) -> thiết lập GitHub Actions / Cron-job.org gọi endpoint nhắc việc lúc `21:00 Asia/Ho_Chi_Minh` -> kiểm thử toàn luồng thực tế trên trình duyệt máy tính & điện thoại (kể cả Safari).

---

## 8. Lưu ý Kỹ thuật & Quản trị Rủi ro

| Vấn đề | Rủi ro | Giải pháp |
| :--- | :--- | :--- |
| **Cross-Origin Cookie trên PaaS tách rời** | Vercel và Render/Railway khác domain khiến `SameSite=None` cookie bị Safari/Chrome chặn (third-party cookie blocking). | Dùng **Vercel Rewrites (`/api/*` proxy về Backend)** hoặc chung custom domain để giữ `HttpOnly; SameSite=Lax; Secure` Cookie ở trạng thái same-origin. |
| **Server PaaS bị Sleep lỡ Cron 21:00** | `node-cron` chạy trong bộ nhớ tiến trình sẽ không kích hoạt nếu gói PaaS tự ngủ khi không có traffic. | Chuyển lịch chạy sang external trigger (GitHub Actions / Render Cron / cron-job.org) gọi `POST /api/internal/cron/daily-alerts` có `CRON_SECRET` và chống gửi trùng bằng `last_alert_sent_date`. |
| **Giới hạn Gmail SMTP ở môi trường Public** | Gmail cá nhân giới hạn ~500 mail/ngày và dễ bị khóa khi gửi mail xác minh + reset password + nhắc việc cho nhiều user. | Tách lớp `EmailService`: local dùng Gmail SMTP/Console preview, production dùng dịch vụ transactional email chuyên dụng (**Resend / Brevo**) kèm tách `try/catch` từng user. |
| **Lệch ngày/tuần giờ VN (00:00–07:00)** | Dùng UTC (`toISOString()`) làm sai `due_date`, sai mốc reset trần 10 điểm/ngày & 28 điểm/tuần và gửi cron sai giờ. | Luôn chuẩn hóa ngày/tuần qua `Asia/Ho_Chi_Minh` (`Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })`) và đặt `TZ=Asia/Ho_Chi_Minh`. |
| **Race Condition (Trần thưởng, Coin & Số lượng đặt)** | Bấm đúp song song gây vượt trần ngày/tuần, âm tiền, mua trùng đồ duy nhất hoặc đặt quá số lượng `quantity` sở hữu. | Khóa dòng user (`SELECT ... FROM users WHERE id = ? FOR UPDATE`) trong Transaction kết hợp `UNIQUE KEY` ở tầng MySQL. |
| **Lách khóa 5 phút bằng cách sửa Task** | Tạo task `normal/daily` chờ 5 phút rồi sửa thành `important/weekly` để nhận thưởng ngay. | Tự động reset `eligible_at = NOW()` khi sửa nâng `priority` hoặc `timeframe` + áp trần thưởng tuần 28 điểm. |
| **HTML Injection & Bảo mật mật khẩu/token** | Chèn script qua tên task vào email; lộ token reset trong DB; `bcrypt` cắt ngầm mật khẩu > 72 byte. | Escape HTML mọi dữ liệu user trong email; chỉ lưu **SHA-256 hash** của token xác minh/reset; validate mật khẩu `8–72` ký tự, `bcrypt` salt $\ge 10$, rate-limit mọi endpoint auth. |
