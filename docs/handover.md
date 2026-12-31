# Tài liệu bàn giao: Giặt Là Cô Ba

Người bàn giao: Cao Chi Thien (tiếp quản cùng AI Agent)                     Ngày: 2026-12-31

---

## 1. App làm gì (Project Overview)

Ứng dụng web quản lý phiếu giặt cho tiệm **Giặt Là Cô Ba**, phục vụ nhân viên quầy trong phạm vi nội bộ:
- Tiếp nhận phiếu giặt mới (tên khách, số điện thoại `0\d{9}`, dịch vụ `Giặt` / `Giặt sấy` / `Giặt ủi`, số kg `0 < w <= 100`, tùy chọn **Giặt gấp**) và hiển thị tiền tạm tính trực tiếp trên form (`src/App.jsx`, `server.js`).
- Tìm kiếm phiếu theo tên hoặc số điện thoại (`?q=`) và lọc theo trạng thái (`?status=`).
- Chuyển trạng thái xử lý của phiếu theo quy trình quy định và huỷ phiếu khi còn ở trạng thái `Mới nhận`.
- Hiển thị thống kê số phiếu đã trả và doanh thu theo ngày (`GET /api/report`).

---

## 2. Original Baseline & Git History

- **Branch:** `main`
- **3 commit gốc (giữ nguyên hoàn toàn lịch sử và tác giả `Tuan Pham <tuan@example.com>`):**
  1. `450ca41b75a782d0b44fa67408759a585c751252` — `init`
  2. `23a5bc9cbaeb79b9a2d6666313d9b9404227ade7` — `server xong`
  3. `e4b4927c237873b29f56aa4e8207d0d2076ca729` — `giao dien, sua gia, bo csv` *(Original HEAD)*
- **3 commit triển khai & bảo trì có kiểm soát (`Cao Chi Thien <183385776+Thiencc03-07-2006@users.noreply.github.com>`):**
  4. `59aac16ac3c311f6a8180856918a221c82fcf458` — `fix(pricing): apply 10% discount from 5 kg inclusive (#7)` (Bug Fix commit: `server.js`, `package.json`, `test/order-pricing.test.js`)
  5. `35f2169fe474f5d8905ef850480e075ceb368e06` — `feat(orders): support express laundry service` (Change Request commit: `server.js`, `src/App.jsx`, `src/style.css`, `test/express-orders.test.js`)
  6. `7594abdf85d05b8990714dc1c1082d118564201f` — `fix(orders): harden schema validation and date consistency` (Review Resolution commit: `server.js`, `test/review-regressions.test.js`)
- **Các commit tài liệu, vệ sinh Git & đồng bộ bàn giao cuối:**
  7. `05ab33b75d2d1bc8266aad2cb6bb4de72090f978` — `docs: complete legacy project handover and verification evidence`
  8. `c553be8743db709b58c7f9942dbb120bd31a9571` — `chore(git): exclude local databases and sensitive artifacts`
  9. Commit đồng bộ trạng thái bàn giao cuối (cập nhật xác nhận Human PASS Bug #7, Gate G10, `REQ-20` và chuẩn hóa đường dẫn `docs/evidence/`).

---

## 3. Kiến trúc, Cách chạy và Vận hành

- **Kiến trúc:** Single-origin Node.js HTTP server (`server.js`) dùng `node:sqlite` (`DatabaseSync`) và phục vụ giao diện React 19 đã build sẵn bởi Vite 7 trong thư mục `dist/`.
- **Yêu cầu môi trường:** Node.js `>=22.13.0` (kiểm thử trên `v26.15.0`, npm `11.21.3`).
- **Biến môi trường (đã bảo toàn contract):**
  - `PORT` (mặc định `4310`)
  - `DB_PATH` (mặc định `./shop.db`)
- **Lệnh chạy và kiểm:**
  ```bash
  npm install
  npm test
  npm run build
  npm start
  ```
  - URL mặc định: `http://localhost:4310`
  - Chế độ dev frontend: `npm run dev` (cổng `4311`, proxy `/api` → `http://localhost:4310` theo `vite.config.js`).

---

## 4. API Contract & Database Schema (Trạng thái hiện tại vs Baseline gốc)

> [!NOTE]
> **Phân biệt lịch sử vs hiện tại:** Ở baseline gốc (`e4b4927`), bảng `orders` có 10 cột (chưa có `express`), JSON response chưa có `express`, và hàm `calc` ở `server.js` bị lỗi dùng `weight > 5` thay vì `weight >= 5`. Implementation hiện tại đã sửa lỗi biên `5 kg` và bổ sung trường `express` mà vẫn giữ nguyên toàn bộ 4 đường dẫn API và 10 trường dữ liệu cũ.

### API Endpoints hiện tại (`server.js`)

| Method & Path | Input | Response | Ghi chú |
|---|---|---|---|
| `GET /api/orders?q=&status=` | Query `q`, `status` | `200` Mảng JSON phiếu (`id DESC`) | Tìm theo `customer`/`phone`, lọc theo `status`. |
| `POST /api/orders` | `{ customer, phone, service, weight, express? }` | `201` JSON phiếu mới / `400` `{ error }` | `express` mặc định `false`; chỉ chấp nhận boolean (`true`/`false`), sai kiểu trả `400`. |
| `POST /api/orders/:id/status` | `{ status }` | `200` JSON phiếu cập nhật / `404`, `409` `{ error }` | Chuyển hợp lệ; gán `deliveredDate` khi `delivered`. |
| `GET /api/report?date=YYYY-MM-DD` | Query `date` (mặc định hôm nay) | `200` `{ date, count, revenue }` | Tổng hợp phiếu `delivered` theo `deliveredDate`. |

- **JSON Fields (`toJson(r)`):** `id`, `customer`, `phone`, `service`, `weight`, `total`, `status`, `receivedDate`, `pickupDate`, `deliveredDate`, `express` (`boolean`).

### Database Schema hiện tại (`orders` — 11 cột)

```sql
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
  status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT,
  express INTEGER NOT NULL DEFAULT 0 CHECK (express IN (0, 1))
)
```

- Khi bảng trống (`c == 0`), `server.js` tự seed 4 phiếu mẫu (`express = 0`).

---

## 5. Sơ đồ (Mermaid — Phản ánh implementation hiện tại)

> [!NOTE]
> Cú pháp Mermaid dưới đây đã được kiểm tra tĩnh theo đúng mã nguồn `server.js` và `src/App.jsx` sau commit `7594abd` (chưa chạy qua công cụ render ảnh tự động).

### System Architecture

```mermaid
flowchart LR
    Browser["Trình duyệt (React App - src/App.jsx)"] -->|"HTTP GET/POST /api/*"| Server["Node.js HTTP Server (server.js :4310)"]
    Browser -->|"HTTP GET / & assets"| Server
    Server -->|"Đọc static files"| Dist["Thư mục dist/ (Vite build)"]
    Server -->|"node:sqlite DatabaseSync"| DB[("SQLite DB (shop.db / DB_PATH, 11 cột)")]
```

### Order Creation Sequence (`POST /api/orders`)

```mermaid
sequenceDiagram
    actor User as Nhân viên
    participant UI as React UI (App.jsx)
    participant API as Node Server (server.js)
    participant DB as SQLite (orders)

    User->>UI: Nhập tên, SĐT, dịch vụ, số kg, tích Giặt gấp (nếu cần)
    UI->>UI: Tính tạm tính (w >= 5 giảm 10%, express +30%, Math.round)
    User->>UI: Bấm "Lưu phiếu"
    UI->>API: POST /api/orders {customer, phone, service, weight, express}
    API->>API: Validate trường cơ bản & strict boolean express (mặc định false)
    API->>API: calc(service, w, isExpress): >=5kg giảm 10%, gấp +30%, Math.round
    API->>API: Lấy 1 mốc now = new Date(); today = day(0, now); pickup = isExpress ? today : day(2, now)
    API->>DB: INSERT INTO orders (..., status='received', received_date=today, pickup_date=pickup, express=0|1)
    DB-->>API: lastInsertRowid
    API->>DB: SELECT * FROM orders WHERE id = ?
    DB-->>API: Row dữ liệu
    API-->>UI: 201 JSON (kèm express boolean)
    UI->>UI: Reset form (express: false)
    UI->>API: GET /api/orders & GET /api/report
    API-->>UI: Danh sách mới (hiện nhãn GẤP nếu express=true) & thống kê ngày
```

### Order Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> received : POST /api/orders (Mới nhận)
    received --> washing : POST /api/orders/:id/status (Đang giặt)
    received --> cancelled : POST /api/orders/:id/status (Đã huỷ)
    washing --> ready : POST /api/orders/:id/status (Chờ trả)
    ready --> delivered : POST /api/orders/:id/status (Đã trả, set delivered_date = day(0))
    cancelled --> [*]
    delivered --> [*]
```

---

## 6. Kiểm chứng thủ công & Đối chiếu README cũ

### Ba điều (và 5 nhận định) đã đối chiếu ở Phase 1–2

| ID | Điều agent nói | Trạng thái Agent / Source | Tôi (người tiếp quản) kiểm bằng cách | Kết quả Human Verification |
|---|---|---|---|---|
| MV-01 | Ứng dụng chạy ở cổng `4310` (không phải `3000`) và hiển thị tiêu đề `Giặt Là Cô Ba` (`server.js#L9`, `src/App.jsx#L52`) | Agent & Browser PASS (`docs/evidence/mv-01-app-overview.png`) | Mở `http://localhost:4310` và đối chiếu `server.js` | **Human PASS** (duyệt G1) |
| MV-02 | DB mới khởi tạo có 4 phiếu mẫu, gồm `#4 Chị Hạnh` 5 kg Giặt sấy `100.000 đ` | Agent & Browser PASS (`docs/evidence/mv-01-app-overview.png`) | Quan sát danh sách 4 phiếu trên màn hình | **Human PASS** (duyệt G1) |
| MV-03 | Nhập 5 kg Giặt sấy trước khi sửa hiện tạm tính `90.000 đ` nhưng lưu thành `100.000 đ` | Agent Browser PASS (`docs/evidence/bug-07-before-save.png`, `docs/evidence/bug-07-after-save.png`) | Browser Agent tái hiện ở Phase 3; người tiếp quản đã tự kiểm tra trực tiếp trên trình duyệt và xác nhận lúc `2026-12-31 09:28+07:00` | **Human PASS** (xác nhận `2026-12-31 09:28+07:00`) |
| MV-04 | Vòng đời đi qua `received` → `washing` → `ready` → `delivered` (hoặc `cancelled`) | Automated tests & Browser cô lập PASS | Kiểm chứng qua API/UI test ở Phase 8 & 10 | **Agent PASS** |
| MV-05 | Dữ liệu lưu trong `shop.db` (SQLite), không có `data.json` | Agent & Filesystem/SQLite read-only PASS | Kiểm tra trực tiếp tệp `shop.db` trong thư mục dự án | **Human PASS** (duyệt G1) |

### README cũ (`e4b4927`) sai / lỗi thời ở đâu

Toàn bộ các điểm sai ở README gốc đã được đối chiếu ở Phase 2 và xử lý trong `README.md` mới:
1. Lệnh chạy ghi `npm run server` (sai — script thực tế là `npm start`, thiếu `npm run build` và `npm test`).
2. Cổng ghi `3000` (sai — cổng mặc định là `4310`, cấu hình qua `PORT`).
3. Nơi lưu dữ liệu ghi `data.json` (sai — lưu trong SQLite `shop.db` / `DB_PATH`).
4. Điều kiện giảm giá ghi `từ 10 kg` (sai — quy tắc nghiệp vụ là từ `5 kg`; frontend dùng `w >= 5`, backend trước sửa bị lỗi `weight > 5`).
5. Trạng thái ghi thiếu `ready` (*Chờ trả*) và `cancelled` (*Đã huỷ*).
6. Ghi còn tính năng xuất CSV cuối tháng (lỗi thời — đã bị bỏ từ commit `e4b4927`).
7. Thiếu thông tin phiên bản Node.js `>=22.13.0`, bảng giá dịch vụ, biến môi trường, thời gian hẹn trả, thống kê ngày, API contract và tính năng Giặt gấp mới.

---

## 7. Phiếu lỗi #7

- **Cách tái hiện (Browser Agent trên `http://localhost:4310`):** Nhập phiếu thử `Test Bug 07`, `0900000007`, `Giặt sấy` (`wash_dry`), `5` kg. Trước lưu màn hình hiển thị `Tạm tính: 90.000 đ` (`docs/evidence/bug-07-before-save.png`); bấm Lưu 1 lần tạo phiếu `#5` ghi `100.000 đ` (`docs/evidence/bug-07-after-save.png`). *(Người tiếp quản đã trực tiếp kiểm tra lại trên trình duyệt và xác nhận **Human PASS** lúc `2026-12-31 09:28+07:00`.)*
- **Nguyên nhân (đối chiếu kỹ thuật):** Trong hàm `calc(service, weight)` ở `server.js` (trước commit `59aac16`), điều kiện giảm giá bị viết là `if (weight > 5)` (thiếu dấu `=`), trong khi bảng giá quy định từ `5 kg` trở lên được giảm 10% và frontend `src/App.jsx` dùng `w >= 5`. Vì vậy mọi đơn đúng bằng `5 kg` không được giảm giá khi lưu ở backend.
- **Đã sửa gì (`commit 59aac16`):** Sửa duy nhất điều kiện `weight > 5` thành `weight >= 5` trong `server.js`, bổ sung script `npm test` (`package.json`) và regression test `test/order-pricing.test.js`.
- **Test đỏ trước, xanh sau:**
  - **RED (`docs/evidence/bug-07-red.txt`):** `npm test` → Exit code `1`, `5` tests: `2` PASS (`4.9 kg`, `5.1 kg`), `3` FAIL đúng tại mốc `5 kg` (`100000 !== 90000`, `75000 !== 67500`, `150000 !== 135000`).
  - **GREEN (`docs/evidence/bug-07-green.txt`):** `npm test` → Exit code `0`, `5/5` PASS.
  - **Browser sau sửa (`docs/evidence/bug-07-fixed-before-save.png`, `docs/evidence/bug-07-fixed-after-save.png`):** Phiếu `#6 Test Bug 07 Fixed` hiển thị `Tạm tính: 90.000 đ` và lưu đúng `90.000 đ`.
- **Phiếu đã lưu sai trước đó:** Theo quyết định của người tiếp quản tại G0 follow-up: **không sửa giá phiếu `#4 Chị Hạnh` (`100.000 đ`), không tính lại giá phiếu cũ, giữ nguyên toàn bộ dữ liệu nghiệp vụ lịch sử.**

---

## 8. Yêu cầu đổi: Giặt gấp (`express`)

- **Quyết định triển khai được phê duyệt tại G5 (`docs/change-request-plan.md`):**
  - `D-01`: `express` chỉ nhận boolean (`true`/`false`), bỏ trống mặc định `false`, sai kiểu trả HTTP `400`.
  - `D-02`: Giữ thứ tự `ORDER BY id DESC` (không đẩy phiếu gấp lên đầu).
  - `D-03`: Sửa tối thiểu tại `server.js` và `src/App.jsx`, không tách module dùng chung.
  - `D-04`: Backup `shop.db` ngoài Git repository.
  - `D-05`: `Math.round()` một lần ở cuối.
  - Áp dụng `CHECK (express IN (0, 1))` trên cột `express INTEGER NOT NULL DEFAULT 0`.
- **Đã đổi gì (`commit 35f2169`):**
  - `server.js`: Bổ sung cột `express` cho fresh DB và migration idempotent trong transaction (`ALTER TABLE ...`) cho DB cũ; validation boolean `express`; `calc(service, weight, express)` nhân `1.3` sau giảm giá; `pickup_date` bằng ngày nhận cho phiếu gấp và `+2` ngày cho phiếu thường; `toJson` trả `express: Boolean(r.express)`.
  - `src/App.jsx` & `src/style.css`: Checkbox `Giặt gấp (+30%)` mặc định `false`, reset sau lưu, giữ nguyên khi lỗi, tính `preview` khớp backend, hiển thị badge đỏ `GẤP` (`.badge-express`) chỉ khi `o.express === true`.
  - `test/express-orders.test.js`: 21 tests (RED `docs/evidence/cr-red.txt`: `5` PASS / `21` FAIL → GREEN `docs/evidence/cr-full-green.txt`: `26/26` PASS).
- **Dữ liệu cũ, sao lưu và migration (`docs/evidence/cr-backup-verification.txt`, `docs/evidence/cr-main-migration-verification.txt`):**
  - Đã dừng server `:4310` và sao lưu `shop.db` ra ngoài repo trước khi chạy code mới: `../backups/shop.db.pre-cr.20261231-080957.bak` (`12.288` bytes, SHA-256 `D98A8D41B7D11F2DD8F539D0040EC279CC74CB779F6E3076FB1C25A94A7B2AD2`), thử restore trên bản sao tạm (`integrity_check = ok`).
  - Thử migration & browser verification trên bản sao cô lập (`:4315`, `docs/evidence/cr-migration-verification.txt`, `docs/evidence/cr-*.png`), sau đó migration `shop.db` chính (`:4310`): lên `11` cột, giữ nguyên `6` bản ghi cũ (`express = 0`, `fp10_16 = 881554a88fbf8a3faf0b986250109faa157319c00880d324cc2cae4a00be1287`, `#4 = 100.000`, `#5 = 100.000`, `#6 = 90.000`), restart idempotent, `integrity_check = ok`.
- **Cách quay lại bản trước:** Dừng server, bảo toàn `shop.db` và sidecar hiện tại để kiểm tra, đối chiếu bản backup ngoài repo (`shop.db.pre-cr.20261231-080957.bak` hoặc `shop.db.pre-review-restart.20261231-085014.bak`) trên bản sao thử nghiệm trước khi khôi phục có phê duyệt.

---

## 9. Independent Review (Phase 9) & Review Resolution (Phase 10)

- **Independent Review (`docs/independent-review.md`):** Thực hiện trong phiên AI riêng với verdict **PASS WITH FINDINGS** (`0` P0/P1/P2, `3` P3 `REV-01..REV-03`, `3` INFO `REV-04..REV-06`).
- **Xử lý theo phê duyệt G8 (`docs/review-resolution.md`, commit `7594abd`):**

| ID | Mức độ / Nguồn | Quyết định G8 | Kết quả thực hiện |
|---|---|---|---|
| **REV-01** | `P3` (`CR-INTRODUCED`) | **FIX** | Bổ sung kiểm tra `DEFAULT 0` và `hasValidExpressCheck()` cho cột `express` đã tồn tại trong `server.js`; `SCHEMA-01..07` PASS. |
| **REV-02** | `P3` (`CR-INTRODUCED`) | **FIX** | Cập nhật `day(n, baseDate = new Date())` và dùng chung một `now` trong `POST /api/orders`; fake-clock qua nửa đêm / tháng / năm / năm nhuận PASS. |
| **REV-03** | `P3` (`TEST-QUALITY`) | **PARTIAL FIX / TECHNICAL DEBT** | Bổ sung 11 tests trong `test/review-regressions.test.js` (gồm huỷ phiếu gấp); automated frontend DOM test giữ nguyên là Technical Debt. |
| **REV-04** | `INFO` (`LEGACY-EXISTING`) | **TECHNICAL DEBT** | Giữ nguyên hành vi legacy (`b.weight` boolean coercion, body size, double-submit) ngoài phạm vi. |
| **REV-05** | `INFO` (`DOC-EVIDENCE`) | **FIX AT PHASE 11** | **Đã đóng** ở Phase 11 (`README.md`, sơ đồ & schema trong `docs/handover.md` đã đồng bộ). |
| **REV-06** | `INFO` (`DOC-EVIDENCE`) | **HUMAN VERIFIED PASS** | Người tiếp quản đã trực tiếp kiểm tra trên trình duyệt và xác nhận **PASS** lúc `2026-12-31 09:28+07:00`. |
| **REV-07** | Follow-up Evidence | **EVIDENCE PROVENANCE** | Đã đối chiếu 2 artifact gốc từ Browser Agent `:4315` (`08:12:39`) và `:4310` (`08:21:23`): cùng React bundle/viewport/6 phiếu nên PNG trùng byte (`182.082` B, `C574926A...`). |
| **REV-08** | Follow-up Log | **VERIFIED** | Lần chạy parity đầu ở Phase 9 thoát `1` do PowerShell stripping double quotes trong `-e`; chạy lại qua stdin exit `0`, `60.000` tổ hợp (`0.01..100.00 kg` bước `0.01`), `0` mismatches. |

- **Kết quả kiểm tra sau Review Resolution (`docs/evidence/review-green.txt`, `docs/evidence/review-build.txt`, `docs/evidence/final-runtime-verification.txt`):**
  - `npm test`: **`37/37` PASS** (`0` FAIL, `0` skipped).
  - `npm run build`: PASS.
  - Main runtime restart (`:4310`, kèm pre-review-restart backup `shop.db.pre-review-restart.20261231-085014.bak`): Startup sạch, `GET` APIs & Browser smoke test (`docs/evidence/final-main-orders.png`, `docs/evidence/final-main-preview.png`) PASS, `shop.db` giữ `11` cột, `6` dòng, `fp10_16 = 881554a8...`, `fp11_16 = cfbecff7...`.

---

## 10. Rủi ro, Giới hạn hiện hữu và Nợ kỹ thuật (Chưa làm)

### Nợ kỹ thuật (Technical Debt)
1. **Logic tính giá trùng lặp** giữa `src/App.jsx` và `server.js` (giữ theo `D-03`; đã kiểm chứng parity trên 60.000 tổ hợp nhưng vẫn là rủi ro bảo trì nếu sửa một bên).
2. **Chưa có automated frontend DOM test suite** cho `src/App.jsx` (chỉ có kiểm chứng browser thật).
3. **`POST` request ở frontend** chưa đặt header `Content-Type: application/json`.
4. **Thẻ phiếu UI** chưa hiển thị `deliveredDate` dù API có trả về.
5. **Form inputs** chưa có thuộc tính `id`/`name` (DevTools accessibility hint) và thiếu `favicon.ico` (404).
6. **Legacy `POST` validation & robustness (`REV-04`):** `Number(true) === 1` trên `weight`, `body(req)` chưa giới hạn dung lượng, nút `Lưu phiếu` chưa chặn double-submit.

### Giới hạn hiện hữu & Giới hạn kiểm chứng
- Không có đăng nhập/phân quyền; không sửa/xóa được phiếu đã lưu; chưa có in phiếu.
- **`Human Reproduction` trực tiếp Bug #7 (`MV-03`):** Đã được người tiếp quản tự kiểm tra trực tiếp trên trình duyệt và xác nhận **PASS** lúc `2026-12-31 09:28+07:00` (không còn tồn đọng kiểm chứng).
- Parser `hasValidExpressCheck()` hỗ trợ các dạng DDL chuẩn (`IN (0,1)`, `IN (1,0)`, `express=0 or express=1`, `DEFAULT 0`/`(0)`) và có giới hạn đối với string literal chứa `--`/`/*` trong các DDL ngoài phạm vi hợp đồng `orders`.
