# Change Request Implementation Plan: Giặt Gấp (`express`)

**Ngày lập:** 2026-12-31  
**Baseline commit:** `59aac16ac3c311f6a8180856918a221c82fcf458` (`fix(pricing): apply 10% discount from 5 kg inclusive (#7)`)  
**Change Request commit:** `35f2169fe474f5d8905ef850480e075ceb368e06` (`feat(orders): support express laundry service`)  
**Trạng thái:** **G6 & G7 APPROVED / CLOSED** — Đã migration `shop.db` chính (`11` cột, `6` dòng nguyên vẹn), commit Change Request `35f2169`, và lập `docs/independent-review-handoff.md` chuẩn bị cho **Phase 9 (Independent Code Review trong phiên mới)**.

---

## 1. Objective

Triển khai yêu cầu thay đổi **Nhận giặt gấp** ([docs/change-request.md](change-request.md)) cho ứng dụng **Giặt Là Cô Ba** với phạm vi tối thiểu, bảo toàn toàn bộ API contract hiện hữu, giữ nguyên dữ liệu lịch sử trong `shop.db`, và bảo đảm không gây hồi quy cho Bug #7 hoặc các tính năng đang chạy.

---

## 2. Current Baseline

- **Git:** Branch `main`, HEAD `59aac16ac3c311f6a8180856918a221c82fcf458` (`4` commits: `3` commit gốc của `Tuan Pham` + `1` commit fix Bug #7 của `Cao Chi Thien`).
- **Tests:** `npm test` chạy [test/order-pricing.test.js](../test/order-pricing.test.js) (`5/5` PASS).
- **Build:** `npm run build` xuất `dist/` thành công.
- **Database (`shop.db`):** Bảng `orders` có `10` cột (`id`, `customer`, `phone`, `service`, `weight`, `total`, `status`, `received_date`, `pickup_date`, `delivered_date`), hiện có `6` bản ghi (`#1..#6`).
- **Runtime:** Đang chạy tại `http://localhost:4310` (`PORT` mặc định `4310`, `DB_PATH` mặc định `shop.db`).

---

## 3. Requirements Traceability Matrix

### 3.1. Explicit Requirements (từ `docs/change-request.md`)

| ID | Yêu cầu | Nguồn | Trạng thái |
|---|---|---|---|
| CR-01 | Lúc nhập phiếu có ô đánh dấu **Giặt gấp** (mặc định không chọn). | `change-request.md#L7` | Planned |
| CR-02 | Phiếu gấp tính thêm **30%**, cộng **sau khi** đã giảm giá (nếu được giảm). Ví dụ: 3 kg giặt sấy gấp = `78.000`; 5 kg giặt sấy gấp = `117.000`. | `change-request.md#L8,L16` | Planned |
| CR-03 | Phiếu gấp hẹn trả **trong ngày**. Phiếu thường vẫn hẹn trả **sau 2 ngày**. | `change-request.md#L9` | Planned |
| CR-04 | Danh sách phiếu hiện chữ **GẤP** để thợ làm trước. | `change-request.md#L10` | Planned |
| CR-05 | Số tạm tính trên màn hình phải **bằng** số lưu vào phiếu. | `change-request.md#L11` | Planned |
| CR-06 | Phiếu đã ghi trước đây giữ nguyên giá, không coi là gấp; dữ liệu cũ không được mất. | `change-request.md#L12` | Planned |
| CR-07 | `POST /api/orders` nhận thêm `express` (`true`/`false`, bỏ trống là `false`); phiếu trả về từ API có trường `express`. | `change-request.md#L14` | Planned |

### 3.2. Existing Behavior to Preserve

- Toàn bộ đường dẫn API hiện hữu: `GET /api/orders`, `POST /api/orders`, `POST /api/orders/:id/status`, `GET /api/report`.
- Toàn bộ tên trường JSON hiện hữu: `id`, `customer`, `phone`, `service`, `weight`, `total`, `status`, `receivedDate`, `pickupDate`, `deliveredDate`.
- Biến môi trường `PORT`, `DB_PATH` và lệnh `npm start`.
- Bảng giá (`wash`: 15.000, `wash_dry`: 20.000, `wash_iron`: 30.000) và giảm 10% từ `5 kg` trở lên (`weight >= 5`).
- Quy tắc validate `customer`, `phone` (`/^0\d{9}$/`), `service`, `weight` (`0 < w <= 100`), chuyển trạng thái (`received` → `washing`/`cancelled`, `washing` → `ready`, `ready` → `delivered`), tìm kiếm `q`, lọc `status`, thống kê `/api/report`.

### 3.3. Derived Requirements

- **Migration an toàn cho DB cũ:** `shop.db` hiện có chưa có cột `express`; server phải tự nâng cấp schema an toàn, idempotent khi khởi động mà không xóa/làm mất dữ liệu cũ.
- **Trả về `express` thống nhất ở mọi endpoint trả phiếu:** `GET /api/orders`, `POST /api/orders`, `POST /api/orders/:id/status` cùng dùng `toJson(r)` nên đều phải trả `express: Boolean(r.express)`.
- **Tính ngày nhất quán sát nửa đêm:** Khi tạo phiếu gấp, `received_date` và `pickup_date` phải dùng cùng một giá trị ngày hiện tại (không gọi `day(0)` hai lần rời rạc qua mốc 00:00).

### 3.4. Ambiguities & Open Decisions

- **Kiểu dữ liệu không hợp lệ cho `express`** (`null`, `0`, `1`, `"true"`, `"false"`, v.v.): Cần chốt trả HTTP `400` hay ép kiểu.
- **Thứ tự danh sách phiếu:** Giữ `ORDER BY id DESC` kèm nhãn `GẤP`, hay ưu tiên đẩy phiếu `GẤP` lên trên?
- **Làm tròn số lẻ khi `+30%`:** Giữ `Math.round` một lần ở cuối (khớp kiểu `INTEGER` của cột `total`) hay làm tròn từng bước?
- **Trùng lặp hàm tính giá (`server.js` và `src/App.jsx`):** Sửa tại chỗ cả hai nơi (tối thiểu) hay tách file chung?
- **Vị trí lưu backup `shop.db`:** Lưu ngoài thư mục repo (`../backups/`) để an toàn tuyệt đối với Git.

### 3.5. Out-of-Scope Improvements

- Sửa notice DevTools form thiếu `id`/`name` (technical debt ngoài phạm vi).
- Thêm bộ lọc riêng theo `express` trên UI (chưa được yêu cầu).
- Hiển thị `deliveredDate` trên thẻ phiếu hoặc thêm tính năng in phiếu / xuất CSV.
- Cập nhật `README.md` (thực hiện ở Phase 11 sau khi hoàn tất Change Request & Review).

---

## 4. Acceptance Criteria

1. Form tạo phiếu có checkbox **Giặt gấp**, mặc định chưa đánh dấu (`false`).
2. Nhập `3 kg` Giặt sấy + Giặt gấp: tạm tính = `78.000 đ`, lưu thành `78.000 đ`.
3. Nhập `5 kg` Giặt sấy + Giặt gấp: tạm tính = `117.000 đ`, lưu thành `117.000 đ` (`20.000 × 5 = 100.000` → giảm 10% = `90.000` → cộng 30% = `117.000`).
4. Nhập `5 kg` Giặt sấy thường: tạm tính = `90.000 đ`, lưu thành `90.000 đ`, `pickupDate` = sau `2` ngày (`day(2)`), `express: false`.
5. Phiếu gấp có `receivedDate === pickupDate` (cùng ngày nhận `day(0)`), `express: true`.
6. Danh sách hiển thị nhãn **`GẤP`** rõ ràng trên phiếu gấp; phiếu thường và toàn bộ 6 phiếu cũ (`#1..#6`) **không** có nhãn `GẤP`, giữ nguyên giá và `pickupDate`.
7. `POST /api/orders` không truyền `express` hoặc truyền `express: false` → `express: false`; truyền `express: true` → `express: true`; giá trị sai kiểu trả `400 {error}` (nếu Decision 1 được duyệt).
8. `shop.db` cũ được nâng cấp không mất dữ liệu, `PRAGMA integrity_check` = `ok`, restart server nhiều lần không lỗi.
9. Toàn bộ 5 regression test Bug #7 trong `test/order-pricing.test.js` tiếp tục PASS.

---

## 5. API Contract Proposal

### `POST /api/orders`

- **Request body hiện hữu:** `{ customer, phone, service, weight }`
- **Trường bổ sung:** `express` (tùy chọn, boolean).
- **Quy tắc xử lý đề xuất (tránh bẫy `Boolean("false") === true`):**

| Input `b.express` | Hành vi đề xuất | Trạng thái HTTP |
|---|---|---|
| Không có trường / `undefined` | Mặc định `false` (phiếu thường) | `201` (nếu các trường khác hợp lệ) |
| `false` (boolean) | Phiếu thường (`express = 0`) | `201` |
| `true` (boolean) | Phiếu gấp (`express = 1`) | `201` |
| `null`, `0`, `1`, `"false"`, `"true"`, object, array, v.v. | Từ chối bằng lỗi validation `{error: 'Trường giặt gấp phải là true hoặc false'}` | `400` |

### Response JSON (`toJson(r)`) trên `GET /api/orders`, `POST /api/orders`, `POST /api/orders/:id/status`

- Giữ nguyên 10 trường cũ, thêm `express: Boolean(r.express)` (`true` hoặc `false`).
- **Tác động đến các luồng hiện hữu:**
  - *Order creation:* Tính `total` và `pickup_date` theo `express`.
  - *Order listing:* Mỗi item trả về có thêm `express: boolean`.
  - *Search/filter (`?q=&status=`):* Hoạt động không đổi.
  - *Status transitions:* Hoạt động không đổi; response trả về giữ nguyên `express`.
  - *Daily report (`GET /api/report`):* Không đổi công thức (`count` và `revenue` tổng hợp theo `total` đã lưu của các phiếu `delivered` trong ngày).

---

## 6. Database Migration Proposal

### Schema cập nhật (`orders`)

1. **Khởi tạo DB mới (`CREATE TABLE IF NOT EXISTS`):**
   Thêm `express INTEGER NOT NULL DEFAULT 0 CHECK (express IN (0, 1))` vào câu lệnh `CREATE TABLE IF NOT EXISTS orders (...)`.
2. **Migration cho DB cũ chưa có cột `express`:**
   ```javascript
   const cols = db.prepare('PRAGMA table_info(orders)').all();
   const expressCol = cols.find((c) => c.name === 'express');
   if (!expressCol) {
     db.exec('BEGIN');
     try {
       db.exec('ALTER TABLE orders ADD COLUMN express INTEGER NOT NULL DEFAULT 0 CHECK (express IN (0, 1))');
       db.exec('COMMIT');
     } catch (err) {
       db.exec('ROLLBACK');
       throw err;
     }
   }
   ```
- **Kiểm tra tương thích & đánh giá `CHECK (express IN (0, 1))`:**
  - `SQLite` hỗ trợ `ALTER TABLE ... ADD COLUMN ... INTEGER NOT NULL DEFAULT 0 CHECK (express IN (0, 1))` và áp dụng đồng nhất quy tắc giá trị (`0` hoặc `1`) giữa fresh database và migrated database.
  - Nếu cột `express` đã tồn tại nhưng kiểu/ràng buộc không tương thích (ví dụ `type` không phải `INTEGER` hoặc thiếu `notnull` khi là schema lạ), không âm thầm bỏ qua hoặc tự rebuild bảng mà dừng và báo lỗi rõ ràng.
- **Idempotency & Restart safety:** Kiểm tra `PRAGMA table_info(orders)` trước khi `ALTER TABLE`; chạy lại vô số lần khi restart server hoàn toàn an toàn, không lỗi duplicate column.
- **Dữ liệu cũ:** SQLite tự gán `express = 0` (`false`) cho toàn bộ bản ghi cũ (`#1..#6`) mà không động chạm đến `total`, `received_date`, `pickup_date`, `delivered_date`, `status`.
- **Seed behavior:** `SELECT COUNT(*) AS c FROM orders` vẫn chỉ seed khi bảng trống (`c == 0`), nên DB cũ (`6` dòng) không bao giờ bị reseed hay reset.
- **Mapping SQLite ↔ JSON:** `0` → `false`, `1` (hoặc khác `0`) → `true` qua `Boolean(r.express)`.

---

## 7. Backup & Rollback Plan (cho Phase 7)

*(Chỉ lập kế hoạch ở Phase 6, chưa thực hiện backup trong phase này.)*

1. **Trước khi backup:**
   - Dừng đúng process server `laundry-shop` trên cổng `4310` và xác minh không còn writer nào mở `shop.db`.
   - Kiểm tra sự tồn tại của các tệp sidecar SQLite (`shop.db-wal`, `shop.db-shm`, `shop.db-journal`). Nếu có WAL/journal chưa checkpoint, mở/checkpoint sạch trước khi sao chép (hoặc sao chép kèm kiểm tra tính nhất quán).
2. **Vị trí & quy ước tệp backup:**
   - Nguồn: `D:\Doanh nghiep\AI_Driven_Software_Development\S14\homework-session-14\laundry-shop\shop.db`
   - Đích (ngoài Git repo để không bao giờ bị stage/commit/push): `D:\Doanh nghiep\AI_Driven_Software_Development\S14\homework-session-14\backups\shop.db.pre-cr.<YYYYMMDD-HHMMSS>.bak`
   - Không ghi đè nếu file backup đã tồn tại.
3. **Xác minh backup:**
   - Ghi nhận timestamp, kích thước (bytes), SHA-256 của file gốc và file backup (phải khớp nhau).
   - Chạy `PRAGMA integrity_check;` trên file backup ở chế độ `readOnly: true` (hoặc bản copy kiểm chứng) → phải trả `ok`.
   - Ghi nhận schema snapshot (`PRAGMA table_info(orders)`), `COUNT(*)` (`6`), và SHA-256 fingerprint dữ liệu gốc (`6eef340b...` cho 1–4 và full 6-row fingerprint).
   - Thử restore vào một **bản sao tạm riêng** (không ghi đè `shop.db` chính) và chạy kiểm tra đọc để xác nhận phương án khôi phục hoạt động.
4. **Quy trình Rollback an toàn (Nguyên tắc kiểm soát):**
   - **Không tự động** restore, **không tự động** xóa `WAL`/`SHM`/`journal`, và **không** ghi đè `shop.db` chính khi chưa được người tiếp quản phê duyệt riêng.
   - Nếu migration thực tế thất bại: dừng đúng server, bảo toàn nguyên trạng database hiện tại và các sidecar liên quan trước khi xử lý.
   - Kiểm tra verified backup (SHA-256, `PRAGMA integrity_check`) và xác minh thử nghiệm restore trên bản sao riêng trước khi đề xuất restore lên DB chính.
   - Chỉ thực hiện restore `shop.db` chính sau khi có approval riêng. Không tự động checkout, reset hoặc revert lịch sử Git để rollback.
   - **Điều kiện dừng:** Nếu SHA-256 backup không khớp nguồn hoặc `PRAGMA integrity_check` không trả `ok`, DỪNG ngay, không tiến hành Phase 8.

---

## 8. Frontend Changes (`src/App.jsx`, `src/style.css`)

- **`src/App.jsx`:**
  - State form `f`: `{customer: '', phone: '', service: 'wash', weight: '', express: false}`.
  - Tính `preview`: giữ nguyên đơn giá & `if (w >= 5) preview = preview * 0.9;`, sau đó nếu `f.express` thì `preview = preview * 1.3;`, cuối cùng `preview = Math.round(preview);` (đảm bảo khớp từng đồng với `calc()` ở backend).
  - Form `<form onSubmit={save}>`: thêm `<label className="express-toggle"><input type="checkbox" checked={f.express} onChange={(e) => setF({...f, express: e.target.checked})} /> Giặt gấp (+30%)</label>`.
  - Sau khi `POST /api/orders` thành công: reset `f` về `{customer: '', phone: '', service: 'wash', weight: '', express: false}`.
  - Thẻ phiếu `.card`: hiển thị `{o.express && <span className="badge-express">GẤP</span>}` ngay trên tiêu đề thẻ (ví dụ cạnh `#id customer`).
  - Giữ nguyên: hiển thị `receivedDate`, `pickupDate`, `status`, các nút chuyển trạng thái/huỷ, ô tìm kiếm `q`, lọc `status`, dòng `.report`, thông báo `.msg`.
- **`src/style.css`:**
  - Bổ sung style tối giản cho `.express-toggle` (căn giữa checkbox và chữ trong flex form) và `.badge-express` (nhãn `GẤP` nổi bật dễ nhận biết cho thợ).
- **Ghi chú ngoài phạm vi:** Không sửa cảnh báo thiếu `id`/`name` trên input hiện hữu.

---

## 9. Backend Changes (`server.js`)

- **Schema & Migration:** Bổ sung `express INTEGER NOT NULL DEFAULT 0` cho bảng mới và `ALTER TABLE` idempotent cho DB cũ.
- **`calc(service, weight, express = false)`:**
  ```javascript
  function calc(service, weight, express = false) {
    var p = 0;
    if (service == 'wash') p = 15000;
    if (service == 'wash_dry') p = 20000;
    if (service == 'wash_iron') p = 30000;
    var t = p * weight;
    if (weight >= 5) t = t - t * 0.1;
    if (express) t = t * 1.3;
    return Math.round(t);
  }
  ```
- **Validation `POST /api/orders`:** Kiểm tra `b.express !== undefined && typeof b.express !== 'boolean'` → `400`; `var isExpress = b.express === true;`.
- **Pickup date & Insert:** Dùng một biến `var today = day(0);` cho `received_date`, và `var pickup = isExpress ? today : day(2);` để tránh lệch ngày nếu chạy đúng thời khắc 00:00. Lưu `express` là `isExpress ? 1 : 0`.
- **`toJson(r)`:** Thêm `express: Boolean(r.express)`.
- **Đánh giá việc tách hàm `calc` dùng chung (Refactor vs Minimal):**
  - *Lợi ích tách file chung (`shared/pricing.js`):* Loại bỏ technical debt trùng lặp công thức giữa frontend và backend.
  - *Rủi ro & ảnh hưởng:* Thay đổi cấu trúc module giữa Vite bundle và Node server, thêm bề mặt diff ngoài phạm vi tối thiểu và rủi ro bundler/relative import khi build.
  - *Phương án đề xuất:* Giữ thay đổi tối thiểu trực tiếp trong `server.js` và `src/App.jsx` (không refactor cấu trúc), đồng thời phủ bằng integration test + browser verification đối chiếu tạm tính và giá lưu.

---

## 10. TDD and Regression Test Matrix

Giữ nguyên [test/order-pricing.test.js](../test/order-pricing.test.js) (`5/5` PASS). Bổ sung [test/express-orders.test.js](../test/express-orders.test.js) (dùng `node:test`, `node:assert/strict`, port & SQLite DB tạm riêng):

| Test ID | Nhóm | Input / Kịch bản | Expected Result | Layer | Rationale |
|---|---|---|---|---|---|
| TC-CR-01 | Express Pricing | `wash_dry`, `3 kg`, không truyền `express` | HTTP `201`, `total = 60000`, `express = false` | API + DB | Tương thích ngược request cũ |
| TC-CR-02 | Express Pricing | `wash_dry`, `3 kg`, `express: false` | HTTP `201`, `total = 60000`, `express = false` | API + DB | Phiếu thường tường minh |
| TC-CR-03 | Express Pricing | `wash_dry`, `3 kg`, `express: true` | HTTP `201`, `total = 78000`, `express = true` | API + DB | Ví dụ chuẩn trong CR (`60000 * 1.3`) |
| TC-CR-04 | Express Pricing | `wash_dry`, `5 kg`, `express: false` | HTTP `201`, `total = 90000`, `express = false` | API + DB | Giảm 10% từ 5 kg (phiếu thường) |
| TC-CR-05 | Express Pricing | `wash_dry`, `5 kg`, `express: true` | HTTP `201`, `total = 117000`, `express = true` | API + DB | Giảm 10% rồi +30% (`90000 * 1.3`) |
| TC-CR-06 | Express Boundary | `wash_dry`, `4.9 kg` (`express: true`) | HTTP `201`, `total = 127400` (`20000*4.9*1.3`) | API | Dưới 5 kg không giảm, +30% |
| TC-CR-07 | Express Boundary | `wash_dry`, `5.1 kg` (`express: true`) | HTTP `201`, `total = 119340` (`20000*5.1*0.9*1.3`) | API | Trên 5 kg giảm 10% rồi +30% |
| TC-CR-08 | Express Services | `wash` `5 kg` (`express: true`) & `wash_iron` `5 kg` (`express: true`) | `87750` & `175500` | API | Kiểm đủ 3 dịch vụ |
| TC-CR-09 | Rounding | `wash` `1.1 kg` (`express: true`) (`15000*1.1*1.3 = 21450`), `wash` `0.1 kg` (`1950`), `wash_dry` `0.33 kg` (`6600*1.3 = 8580`), `wash_dry` `5.3 kg` (`106000*0.9*1.3 = 124020`), hoặc `wash` `1.01 kg` (`15150*1.3 = 19695`) / `wash` `0.35 kg` (`5250*1.3 = 6825`), `wash` `0.11 kg` (`1650*1.3=2145`), `wash` `5.55 kg` (`83250*0.9*1.3 = 97402.5` → `97403`) | `Math.round` một lần ở cuối = `97403` | API | Kiểm làm tròn số lẻ |
| TC-CR-10 | Validation | `express: "false"`, `"true"`, `null`, `0`, `1`, `{}` | HTTP `400`, `{error: ...}`, không insert DB | API | Chống ép kiểu sai |
| TC-CR-11 | Pickup Date | Phiếu thường vs phiếu gấp cùng ngày tạo | Thường: `pickupDate === +2 ngày` lịch; Gấp: `pickupDate === receivedDate` | API | Kiểm lịch sử dụng `day()` |
| TC-CR-12 | Date Rollover | Hàm tính ngày `day(n)` qua cuối tháng (vd `31/01 + 2`, `28/02 + 2`) & cuối năm (`30/12 + 2` → `01/01`, `31/12 + 2` → `02/01`) | Khớp logic `Date.setDate` (kiểm bằng helper/child script không đổi clock OS) | Unit/API | Tránh flaky theo giờ máy |
| TC-CR-13 | DB Migration | Tạo legacy SQLite DB (10 cột, chưa có cột `express`, chứa bản ghi cũ) → khởi động server mới → restart lần 2 | Cột `express` được thêm, dữ liệu cũ `express: false`, `total` & `pickupDate` giữ nguyên, `integrity_check = ok`, restart lần 2 không lỗi | Migration + API | Bảo toàn DB cũ & idempotency |
| TC-CR-14 | Existing Flows | `GET /api/orders?q=...&status=...`, `POST /api/orders/:id/status` (hợp lệ & `409` không hợp lệ), `GET /api/report` | Hành vi cũ hoạt động đúng, response có `express` | API | Không hồi quy tính năng cũ |

---

## 11. File-by-File Implementation Scope

| File | Mục đích thay đổi |
|---|---|
| `server.js` | Thêm cột `express` (init + migration idempotent), validation `express`, công thức `calc(..., express)`, `pickup_date` trong ngày cho phiếu gấp, `toJson` trả `express`. |
| `src/App.jsx` | Thêm checkbox `Giặt gấp` mặc định `false`, cập nhật `preview` nhân `1.3` khi gấp, gửi `express`, reset form, hiển thị badge `GẤP` trên thẻ phiếu. |
| `src/style.css` | Style tối giản cho `.express-toggle` và `.badge-express`. |
| `test/express-orders.test.js` | Bộ kiểm thử tự động TDD cho Change Request (API, migration, ngày hẹn trả, validation, regression). |
| `test/order-pricing.test.js` | **Không sửa** (giữ nguyên làm regression gate cho Bug #7). |

---

## 12. Implementation Task Sequence

| Task ID | Mục tiêu | File được phép sửa | Yêu cầu test | Kết quả mong đợi | Lệnh xác minh | Điều kiện dừng |
|---|---|---|---|---|---|---|
| T-01 (Phase 7) | Backup & xác minh `shop.db` trước khi chạy code mới | Không sửa code; ghi file backup ngoài repo `../backups/` | `PRAGMA integrity_check`, SHA-256, thử restore bản copy | Backup hợp lệ, DB gốc chưa đổi | `Get-FileHash`, `node:sqlite` read-only | Hash lệch hoặc integrity fail |
| T-02 (Phase 8A) | Viết test acceptance/migration & chạy **RED** | `test/express-orders.test.js` | Chạy `npm test` trên code trước CR | `order-pricing.test.js` PASS (5/5); `express-orders.test.js` FAIL vì chưa có `express` | `npm test` | Lỗi cú pháp hoặc test harness |
| T-03 (Phase 8B) | Triển khai backend migration + pricing + pickupDate + validation + `toJson` | `server.js` | Chạy `npm test` | Toàn bộ test backend (Bug #7 + Express + Migration) **PASS (GREEN)** | `npm test` | Bất kỳ test nào FAIL |
| T-04 (Phase 8C) | Triển khai frontend checkbox, preview, badge `GẤP`, CSS | `src/App.jsx`, `src/style.css` | Chạy `npm run build` & `npm test` | Build PASS, không warning, test PASS | `npm run build; npm test` | Build lỗi hoặc sai logic preview |
| T-05 (Phase 8D) | Kiểm chứng migration trên bản sao DB riêng (`isolated test server`) & Browser Verification trên test server | Không sửa code; lưu ảnh vào `docs/evidence/` | Kiểm chứng migration 11 cột, restart idempotent, UI phiếu thường, gấp 3 kg, gấp 5 kg, badge `GẤP`, dữ liệu cũ | Preview = Saved (`78.000`, `117.000`), 6 phiếu cũ nguyên vẹn, DB chính chưa migrate | Browser subagent + `node:sqlite` read-only | Sai số tiền, thiếu badge, đụng DB chính |
| T-06 (Gate G6) | Bảo toàn DB chính & dừng tại **Gate G6 (Production DB Migration Approval)** | `docs/change-request-plan.md`, `docs/handover.md`, `docs/delegation-log.md` | `git diff --check`, `npm test`, `npm run build`, đọc `shop.db` chính | DB chính còn nguyên 10 cột & 6 dòng, verified backup nguyên vẹn, sẵn sàng G6 | `git status; git diff --check` | DB chính bị sửa trước G6 |

---

## 13. Browser Verification Plan (cho Phase 8)

Sau khi build và restart server trên bản đã backup `shop.db`, dùng browser subagent thực hiện tự động:
1. Kiểm tra 6 phiếu cũ (`#1..#6`) giữ nguyên giá, ngày hẹn trả, và **không** có nhãn `GẤP`.
2. Tạo 1 phiếu thường mới (`3 kg` Giặt sấy, không tích Giặt gấp) → xác nhận tạm tính `60.000 đ`, lưu `60.000 đ`, hẹn trả `+2 ngày`, không có nhãn `GẤP`.
3. Tạo 1 phiếu gấp `3 kg` Giặt sấy (tích Giặt gấp) → xác nhận tạm tính `78.000 đ`, lưu `78.000 đ`, hẹn trả **trong ngày**, hiện nhãn `GẤP`.
4. Tạo 1 phiếu gấp `5 kg` Giặt sấy (tích Giặt gấp) → xác nhận tạm tính `117.000 đ`, lưu `117.000 đ`, hẹn trả **trong ngày**, hiện nhãn `GẤP`.
5. Kiểm tra ô tìm kiếm `q`, lọc `status`, và chuyển trạng thái trên phiếu thử nghiệm mới tạo.
- **Screenshot đề xuất:**
  - `docs/evidence/cr-express-3kg-before-save.png`
  - `docs/evidence/cr-express-3kg-after-save.png`
  - `docs/evidence/cr-express-5kg-before-save.png`
  - `docs/evidence/cr-express-5kg-after-save.png`

---

## 14. Evidence Collection Plan

- `docs/evidence/cr-backup-verify.txt` (log kiểm tra backup, SHA-256, `PRAGMA integrity_check`, thử restore bản sao).
- `docs/evidence/cr-red.txt` (output `npm test` ở trạng thái RED).
- `docs/evidence/cr-green.txt` & `docs/evidence/cr-build.txt` (output `npm test` & `npm run build` sau GREEN).
- Các screenshot `cr-express-*.png` từ browser subagent.

---

## 15. Risks & Mitigations

| Rủi ro | Mức độ | Biện pháp giảm thiểu |
|---|---|---|
| Mất/hỏng `shop.db` khi chạy migration lần đầu | Cao | Bắt buộc sao lưu + xác minh SHA-256 & `PRAGMA integrity_check` trước khi khởi động code mới (Phase 7); dùng `BEGIN...COMMIT/ROLLBACK` khi `ALTER TABLE`. |
| Lệch tiền giữa preview UI và backend (`total`) | Trung bình | Kiểm tra đồng nhất công thức (`w >= 5` giảm 10%, sau đó `express` nhân `1.3`, cuối cùng `Math.round`) bằng cả automated test và browser verification. |
| Ép kiểu sai `"false"` thành `true` ở API | Trung bình | Cấm dùng `Boolean(b.express)` trên input; kiểm `typeof b.express === 'boolean'` khi `b.express !== undefined`. |
| Lệch ngày giữa `received_date` và `pickup_date` lúc 23:59:59 | Thấp | Tính `today = day(0)` một lần duy nhất cho cả `received_date` và `pickup_date` của phiếu gấp. |
| File backup bị commit/push nhầm lên GitHub | Cao | Lưu file backup ra ngoài thư mục Git repo (`../backups/`). |

---

## 16. Approved Decisions (Đã phê duyệt tại Gate G5)

1. **D-01 (APPROVED):** Chỉ chấp nhận `express` là boolean (`true`/`false`); nếu không truyền (`undefined`), mặc định `false`. Mọi kiểu dữ liệu khác (`null`, `0`, `1`, `"true"`, `"false"`, array, object, ...) trả HTTP `400`.
2. **D-02 (APPROVED):** Giữ nguyên `ORDER BY id DESC`. Không ưu tiên phiếu gấp lên đầu danh sách.
3. **D-03 (APPROVED):** Sửa tối thiểu pricing logic tại frontend (`src/App.jsx`) và backend (`server.js`). Không refactor thành module dùng chung.
4. **D-04 (APPROVED):** Backup database ngoài Git repository (`D:\Doanh nghiep\AI_Driven_Software_Development\S14\homework-session-14\backups\`).
5. **D-05 (APPROVED):** Giữ `Math.round()` một lần ở cuối quá trình tính giá.
6. **Bổ sung được phê duyệt:** Áp dụng `CHECK (express IN (0, 1))` cho cột `express INTEGER NOT NULL DEFAULT 0` nếu tương thích với SQLite runtime và được kiểm chứng bằng automated test.
7. **Ràng buộc G6:** Chưa migration database chính (`shop.db`), chưa khởi động implementation mới trên `shop.db` chính, chưa commit Change Request và chưa push GitHub cho đến khi qua Gate **G6**.

---

## 17. Definition of Done

- Backup `shop.db` hợp lệ và đã xác minh khôi phục trên bản copy.
- Tất cả test (5 test Bug #7 + bộ test Express/Migration/Regression) đều PASS (`npm test` exit code `0`).
- `npm run build` PASS không warning/lỗi.
- Browser verification xác nhận đúng giao diện, tạm tính = giá lưu, nhãn `GẤP`, ngày hẹn trả, và 6 phiếu cũ nguyên vẹn.
- `git diff` chỉ nằm trong phạm vi Change Request, sẵn sàng cho commit riêng ở G7.

---

## 18. Approval Gates Summary

- **Gate G5:** **APPROVED & CLOSED** (2026-12-31) — Phê duyệt kế hoạch, D-01..D-05 và phạm vi Phase 7–8.
- **Gate G6:** **APPROVED & CLOSED** (2026-12-31) — Đã kiểm chứng pre-migration safety, migration `shop.db` chính (`11` cột, `6` dòng, `integrity_check = ok`), restart idempotency, API GET & browser read-only smoke test.
- **Gate G7:** **APPROVED & CLOSED** (2026-12-31) — Đã tạo commit `35f2169fe474f5d8905ef850480e075ceb368e06` (4 files: `server.js`, `src/App.jsx`, `src/style.css`, `test/express-orders.test.js`).
- **Tiếp theo:** **Phase 9 — Independent Code Review** (thực hiện ở phiên AI mới theo `docs/independent-review-handoff.md`).
