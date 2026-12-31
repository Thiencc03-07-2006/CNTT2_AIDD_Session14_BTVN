# Independent Code Review Handoff — Giặt Là Cô Ba (Phase 9)

> [!IMPORTANT]
> Tài liệu này dành cho **một phiên AI độc lập mới** thực hiện **Phase 9 — Independent Code Review**.
> Reviewer **CHỈ ĐỌC VÀ BÁO CÁO**, tuyệt đối **KHÔNG** sửa mã nguồn, **KHÔNG** sửa test, **KHÔNG** sửa DB, **KHÔNG** commit hay push.

---

## 1. Project Context

- **Ứng dụng:** Web quản lý phiếu giặt tiệm **Giặt Là Cô Ba** (React 19 + Vite 7 ở frontend, Node.js `>=22.13.0` built-in `node:http` & `node:sqlite` ở backend).
- **Repository:** `D:/Doanh nghiep/AI_Driven_Software_Development/S14/homework-session-14/laundry-shop` (branch `main`).
- **Mục tiêu bảo trì:** Tiếp quản codebase legacy, sửa Bug #7 (giảm giá 10% từ 5 kg) và triển khai Change Request (nhận giặt gấp `express`) trong khi bảo toàn API contract hiện hữu, lịch sử Git gốc và dữ liệu cũ trong `shop.db`.

---

## 2. Git Commits Under Review

- **Original Baseline Commit (`HEAD` gốc của tác giả cũ):**
  - `e4b4927c237873b29f56aa4e8207d0d2076ca729` (`Tuan Pham <tuan@example.com>`, `giao dien, sua gia, bo csv`) — commit thứ 3 trong 3 commit gốc (`450ca41`, `23a5bc9`, `e4b4927`).
- **Bug #7 Fix Commit (Commit #4):**
  - `59aac16ac3c311f6a8180856918a221c82fcf458` (`Cao Chi Thien`, `fix(pricing): apply 10% discount from 5 kg inclusive (#7)`)
  - Files: `server.js`, `package.json`, `test/order-pricing.test.js`
- **Change Request Commit (Commit #5):**
  - `35f2169fe474f5d8905ef850480e075ceb368e06` (`Cao Chi Thien`, `feat(orders): support express laundry service`)
  - Files: `server.js`, `src/App.jsx`, `src/style.css`, `test/express-orders.test.js`
- **Lệnh đối chiếu gợi ý (chỉ đọc):**
  - `git diff e4b4927c237873b29f56aa4e8207d0d2076ca729..35f2169fe474f5d8905ef850480e075ceb368e06`
  - `git show 59aac16ac3c311f6a8180856918a221c82fcf458`
  - `git show 35f2169fe474f5d8905ef850480e075ceb368e06`

---

## 3. Specification References

- **Bug Ticket:** [docs/bug-ticket.md](bug-ticket.md)
- **Change Request:** [docs/change-request.md](change-request.md)
- **Approved Plan:** [docs/change-request-plan.md](change-request-plan.md)
- **Handover & Delegation Log:** [docs/handover.md](handover.md), [docs/delegation-log.md](delegation-log.md)

---

## 4. Approved Business Requirements & Decisions

- **Bug #7:** Bảng giá `wash` 15.000 đ/kg, `wash_dry` 20.000 đ/kg, `wash_iron` 30.000 đ/kg; **từ 5 kg (`>= 5`) giảm 10%**. Giữ nguyên giá lịch sử của phiếu cũ (như phiếu `#4 Chị Hạnh` 100.000 đ).
- **Change Request (`express`):**
  1. Checkbox `Giặt gấp (+30%)` mặc định không chọn (`false`), reset sau lưu thành công.
  2. Phụ thu `+30%` tính **sau khi** đã giảm giá `10%` (nếu `weight >= 5`), `Math.round()` một lần ở cuối (`D-05`). Ví dụ: 3 kg giặt sấy gấp = `78.000`, 5 kg giặt sấy gấp = `117.000`.
  3. Phiếu gấp hẹn trả **trong ngày nhận** (`pickupDate === receivedDate`); phiếu thường giữ `+2` ngày.
  4. Danh sách hiển thị nhãn `GẤP` chỉ khi `express === true`, giữ nguyên `ORDER BY id DESC` (`D-02`).
  5. Tạm tính trên UI phải khớp số tiền lưu ở backend; sửa tối thiểu tại chỗ không tách module chung (`D-03`).
  6. Dữ liệu cũ giữ nguyên giá và `pickupDate`, mặc định `express = false`.

---

## 5. Approved API Contract

- Giữ nguyên paths/methods: `GET /api/orders`, `POST /api/orders`, `POST /api/orders/:id/status`, `GET /api/report`.
- Giữ nguyên 10 trường JSON cũ: `id`, `customer`, `phone`, `service`, `weight`, `total`, `status`, `receivedDate`, `pickupDate`, `deliveredDate`.
- **`POST /api/orders` (`D-01`):**
  - `express` bị bỏ trống (`undefined`) → mặc định `false`.
  - Chỉ chấp nhận boolean `true` hoặc `false`; mọi kiểu khác (`null`, `0`, `1`, `"true"`, `"false"`, array, object, ...) trả HTTP `400` `{error}`.
- **Response phiếu (`toJson`):** Có thêm `express` kiểu JSON boolean (`true`/`false`).

---

## 6. Migration Behavior

- Fresh DB khởi tạo bảng `orders` với 11 cột, cột thứ 11 là `express INTEGER NOT NULL DEFAULT 0 CHECK (express IN (0, 1))`.
- Legacy DB: khi khởi động, kiểm tra `PRAGMA table_info(orders)`. Nếu chưa có `express`, mở transaction `BEGIN ... COMMIT/ROLLBACK` chạy `ALTER TABLE orders ADD COLUMN express INTEGER NOT NULL DEFAULT 0 CHECK (express IN (0, 1))`.
- **Ghi chú cần reviewer kiểm tra kỹ:**
  - Nhánh `else if` kiểm tra cột `express` đã tồn tại trong `server.js` mới kiểm `type === 'INTEGER'` và `notnull === 1`, chưa kiểm tra tường minh `dflt_value` hay `CHECK (express IN (0, 1))` trong SQLite `sqlite_master` SQL.
  - Xử lý ngày: phiếu gấp dùng chung một biến `today = day(0)` cho `received_date` và `pickup_date`; phiếu thường vẫn gọi `day(0)` và `day(2)` riêng biệt; chưa có kiểm thử fake clock qua mốc nửa đêm.

---

## 7. Test Inventory & Evidence References

- **Automated tests (`npm test` → `26/26` PASS):**
  - [test/order-pricing.test.js](../test/order-pricing.test.js): 5 integration tests cho Bug #7 (dùng port & DB SQLite tạm riêng).
  - [test/express-orders.test.js](../test/express-orders.test.js): 21 tests (express pricing, rounding, validation `express` sai kiểu, `pickupDate`, legacy DB migration idempotency, `CHECK` constraint, search/filter/status/report regression).
- **Evidence (trong `docs/evidence/`):**
  - Bug #7: `bug-07-before-save.png`, `bug-07-after-save.png`, `bug-07-red.txt`, `bug-07-green.txt`, `bug-07-build.txt`, `bug-07-fixed-before-save.png`, `bug-07-fixed-after-save.png`.
  - Change Request & Migration: `cr-backup-verification.txt`, `cr-red.txt`, `cr-backend-green.txt`, `cr-full-green.txt`, `cr-build.txt`, `cr-migration-verification.txt`, `cr-pre-migration-test.txt`, `cr-main-migration-verification.txt`, `cr-main-migrated-orders.png`, `cr-main-express-preview.png` và các ảnh `cr-*.png` từ môi trường cô lập.
- **Lưu ý:** Chưa có thao tác sửa DB trong review; không đưa DB binary hay PII vào báo cáo review.

---

## 8. Backup Status

- Bản sao lưu `shop.db` trước migration (ngoài Git repo): `D:\Doanh nghiep\AI_Driven_Software_Development\S14\homework-session-14\backups\shop.db.pre-cr.20261231-080957.bak` (`12.288` bytes, SHA-256 `D98A8D41B7D11F2DD8F539D0040EC279CC74CB779F6E3076FB1C25A94A7B2AD2`, đã verify restore trên bản tạm `integrity_check = ok`).
- `shop.db` chính đã migration thành công lên 11 cột (`6` dòng, `fp10_16 = 881554a88fbf8a3faf0b986250109faa157319c00880d324cc2cae4a00be1287`, `integrity_check = ok`) và đang phục vụ tại `http://localhost:4310`.

---

## 9. Existing Technical Debt & Known Limitations

- **Technical Debt (đã ghi nhận, ngoài phạm vi sửa tự ý):**
  1. Logic tính giá trùng lặp giữa `server.js` và `src/App.jsx` (quyết định `D-03` giữ tối thiểu).
  2. Các `POST` ở `src/App.jsx` không gửi header `Content-Type: application/json`.
  3. Thẻ phiếu trên UI chưa hiển thị `deliveredDate`.
  4. Input form chưa có thuộc tính `id`/`name` (DevTools accessibility hint).
  5. Chưa có `favicon.ico` (404 khi tải trang).
  6. `README.md` chưa được cập nhật (theo quy trình sẽ làm ở Phase 11 sau Phase 9–10).
- **Known Limitations:** Không có auth/phân quyền, không sửa/xóa được phiếu đã lưu, tự seed 4 phiếu khi bảng trống, Human Reproduction trực tiếp của người tiếp quản ở Phase 3 đang ở trạng thái `PENDING`.

---

## 10. Review Scope & Rules for Independent Reviewer

- **Bắt buộc đọc đầy đủ:** Cả code mới lẫn toàn bộ code legacy liên quan ([server.js](../server.js), [src/App.jsx](../src/App.jsx), [src/style.css](../src/style.css), [vite.config.js](../vite.config.js), [package.json](../package.json), [test/order-pricing.test.js](../test/order-pricing.test.js), [test/express-orders.test.js](../test/express-orders.test.js)), **không** chỉ đọc các dòng diff.
- **Trục đánh giá:** Correctness, Acceptance criteria, API compatibility, Data integrity, DB migration & backup, Regression, Error handling, Edge cases, Test quality, Security, Maintainability, Scope creep.
- **Quy tắc bắt buộc:**
  - **Chỉ đọc & báo cáo**, không sửa code/test/tài liệu, không chạy ghi vào `shop.db`, không kết luận trước rằng implementation hoàn toàn không có lỗi.
  - Có thể chạy lệnh kiểm tra chỉ đọc (`git diff`, `npm test`, `npm run build` nếu không làm thay đổi trạng thái repo/DB).
- **Định dạng mỗi Finding bắt buộc:**
  - **Finding ID** (vd: `REV-01`)
  - **Severity** (`Critical` / `High` / `Medium` / `Low` / `Info`)
  - **File và dòng code**
  - **Bằng chứng** (trích dẫn code/output cụ thể)
  - **Ảnh hưởng**
  - **Đề xuất xử lý**
