# Báo cáo Independent Code Review (Phase 9)

**Ngày thực hiện:** 2026-12-31  
**Phiên thực hiện:** Phiên review độc lập (REVIEW-ONLY, không sửa code/test/DB)  
**Original Verdict:** **PASS WITH FINDINGS**

---

## 1. Review Scope & Baseline

- **Repository:** `D:/Doanh nghiep/AI_Driven_Software_Development/S14/homework-session-14/laundry-shop` (`main`)
- **Commits được review:**
  - Original baseline: `e4b4927c237873b29f56aa4e8207d0d2076ca729` (3 commit gốc của `Tuan Pham`)
  - Bug #7 Fix: `59aac16ac3c311f6a8180856918a221c82fcf458` (`fix(pricing): apply 10% discount from 5 kg inclusive (#7)`)
  - Change Request: `35f2169fe474f5d8905ef850480e075ceb368e06` (`feat(orders): support express laundry service`)
- **Files đã đọc toàn bộ:** `server.js`, `src/App.jsx`, `src/style.css`, `package.json`, `vite.config.js`, `index.html`, `.gitignore`, `README.md`, `test/order-pricing.test.js`, `test/express-orders.test.js`, `docs/bug-ticket.md`, `docs/change-request.md`, `docs/change-request-plan.md`, `docs/independent-review-handoff.md`, `docs/handover.md`, `docs/delegation-log.md`, và `docs/evidence/*`.

---

## 2. Independent Verification Results (tại thời điểm Phase 9)

- **Automated tests (`npm test`):** Exit code `0`, `26/26` PASS (`0` FAIL, `0` skipped).
- **Production build (`npm run build`):** Exit code `0`.
- **Diff check (`git diff --check`):** Exit code `0`.
- **Floating-point parity (60.000 tổ hợp `(wash, wash_dry, wash_iron) × (0.01..100.00 kg) × (normal, express)`):** `0` mismatches giữa `server.js` (`t - t * 0.1`) và `src/App.jsx` (`preview * 0.9`). *(Lần chạy `-e` đầu tiên gặp lỗi quoting PowerShell, chạy lại qua stdin exit `0`; xem REV-08 trong `docs/review-resolution.md`.)*
- **Main DB (`shop.db`) & Backup:** `11` columns, `6` records (`express = 0`), `PRAGMA integrity_check = ok`, `fp10_16 = 881554a8...`, `fp11_16 = cfbecff7...`; backup SHA-256 `D98A8D41...` nguyên vẹn; `GET /api/orders` & `/api/report` trên `:4310` trả HTTP `200`.

---

## 3. Findings Summary

- **P0 (Critical):** `0`
- **P1 (High):** `0`
- **P2 (Medium):** `0`
- **P3 (Low):** `3` (`REV-01`, `REV-02`, `REV-03`)
- **INFO:** `3` (`REV-04`, `REV-05`, `REV-06`)

---

## 4. Detailed Findings & Original Recommendations

### REV-01 — Kiểm tra schema cột `express` đã tồn tại chưa kiểm `dflt_value` và `CHECK (express IN (0, 1))`
- **Severity:** `P3` (Low) · **Confidence:** `CONFIRMED` · **Origin:** `CR-INTRODUCED`
- **Location:** `server.js#L19-L32`
- **Evidence:** Nhánh `else if` chỉ kiểm `String(expressCol.type).toUpperCase() !== 'INTEGER' || expressCol.notnull !== 1`, bỏ qua `dflt_value` và ràng buộc `CHECK (express IN (0, 1))`.
- **Impact:** Nếu DB tạo ngoài có cột `express INTEGER NOT NULL` nhưng thiếu `DEFAULT 0` hoặc `CHECK`, startup vẫn cho qua (có thể lỗi seed hoặc cho phép ghi giá trị ngoài `0`/`1`). Không xảy ra trên `shop.db` chính hoặc fresh DB.
- **Original Recommendation:** `DEFERRED` (hoặc `FIX BEFORE SUBMISSION`): bổ sung kiểm tra `dflt_value === '0'` và `CHECK (express IN (0, 1))` kèm test.

### REV-02 — Phiếu thường gọi `day(0)` và `day(2)` riêng lẻ có rủi ro lệch ngày qua mốc nửa đêm
- **Severity:** `P3` (Low) · **Confidence:** `THEORETICAL` · **Origin:** `CR-INTRODUCED` / `LEGACY-EXISTING`
- **Location:** `server.js#L109-L112`
- **Evidence:** `var today = day(0); var pickup = isExpress ? today : day(2);` — phiếu gấp dùng chung `today`, phiếu thường gọi `new Date()` hai lần.
- **Impact:** Ở ranh giới `23:59:59.999` → `00:00:00.000`, phiếu thường có thể chênh `3` ngày thay vì `2` ngày.
- **Original Recommendation:** `ACCEPTED RISK CANDIDATE` (hoặc `FIX BEFORE SUBMISSION`): truyền `baseDate = new Date()` vào `day(n, baseDate)` dùng chung cho cả `today` và `pickup`.

### REV-03 — Chưa có automated test ở mức frontend (`src/App.jsx`) và một số edge cases phụ
- **Severity:** `P3` (Low) · **Confidence:** `CONFIRMED` · **Origin:** `TEST-QUALITY`
- **Location:** `test/express-orders.test.js`, `src/App.jsx`
- **Evidence:** 26 tests chỉ kiểm HTTP API/DB; chưa có DOM test cho React UI; chưa có test huỷ phiếu gấp và nhánh lỗi schema không tương thích.
- **Impact:** Rủi ro hồi quy UI nếu sửa `App.jsx` sau này mà không kiểm tra trình duyệt.
- **Original Recommendation:** `TECHNICAL DEBT` / `DEFERRED`: không thêm dependency UI test nặng; cân nhắc bổ sung case backend.

### REV-04 — Các `POST` validation edge cases legacy (`b.weight` boolean, không giới hạn body size, double-submit UI)
- **Severity:** `INFO` · **Confidence:** `CONFIRMED` · **Origin:** `LEGACY-EXISTING`
- **Location:** `server.js#L58-L66,L100-L106`, `src/App.jsx#L33-L40`
- **Original Recommendation:** `TECHNICAL DEBT` (giữ nguyên hành vi legacy ngoài phạm vi).

### REV-05 — `docs/handover.md` còn mô tả API/Mermaid baseline cũ và tiêu đề mục Bug #7 chưa đồng bộ
- **Severity:** `INFO` · **Confidence:** `CONFIRMED` · **Origin:** `DOCUMENTATION-EVIDENCE`
- **Location:** `docs/handover.md#L38-L77,L183`
- **Original Recommendation:** `FIX BEFORE SUBMISSION` (cập nhật đồng bộ trong Phase 11 cùng `README.md`).

### REV-06 — Human Reproduction trực tiếp Bug #7 đang ở trạng thái `PENDING`
- **Severity:** `INFO` · **Confidence:** `CONFIRMED` · **Origin:** `DOCUMENTATION-EVIDENCE`
- **Location:** `docs/handover.md#L84,L109`
- **Original Recommendation:** `NO ACTION REQUIRED` (giữ trung thực trạng thái `PENDING` nếu chưa có xác nhận trực tiếp của người tiếp quản).

---

## 5. Review Limitations

- Kiểm chứng UI thực hiện bằng Browser Agent screenshots trong Phase 8/G6, không thực hiện test DOM tự động trong `npm test`.
- `README.md` chưa được cập nhật vì theo quy trình được chuyển sang Phase 11.
- Tại thời điểm Phase 9, `REV-02` là phân tích lý thuyết (chưa chạy fake clock).
