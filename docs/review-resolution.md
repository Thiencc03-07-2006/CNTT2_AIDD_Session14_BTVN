# Review Resolution Report (Phase 10 — Gate G8 → G9)

**Ngày thực hiện:** 2026-12-31  
**Baseline commit:** `35f2169fe474f5d8905ef850480e075ceb368e06`  
**Trạng thái:** **Đã duyệt Gate G9 & hoàn tất toàn bộ** — đã commit review-fix `7594abd` (code/test), đồng bộ tài liệu/`README.md` tại `05ab33b`, và cập nhật trạng thái bàn giao cuối.

---

## 1. G8 Approval & Approved Dispositions

| ID | Approved Disposition | Hành động thực hiện trong Phase 10 | Trạng thái |
|---|---|---|---|
| **REV-01** | **FIX** | Bổ sung kiểm tra đầy đủ `DEFAULT 0` và `CHECK (express IN (0, 1))` cho cột `express` đã tồn tại + 7 test `SCHEMA-01..07` | **Fixed & Verified** |
| **REV-02** | **FIX** | Cập nhật `day(n, baseDate = new Date())` và dùng chung một `now` trong `POST /api/orders` + fake-clock tests (midnight, month, year, leap-year) | **Fixed & Verified** |
| **REV-03** | **PARTIAL FIX / TECHNICAL DEBT** | Đã bổ sung regression tests cho schema không tương thích (`REV-01`), date rollover (`REV-02`), và cancellation phiếu gấp (`REV-03`). Automated frontend test tiếp tục là Technical Debt | **Backend Fixed / UI Technical Debt** |
| **REV-04** | **TECHNICAL DEBT** | Giữ nguyên hành vi legacy (`b.weight` boolean coercion, body size, double-submit, validation edge cases ngoài phạm vi). Trì hoãn trong phạm vi bài tập (không phải chứng nhận production security) | **Technical Debt** |
| **REV-05** | **FIX AT PHASE 11** | Đã cập nhật đồng bộ `README.md`, API docs, schema & Mermaid diagrams trong `docs/handover.md` (`05ab33b`) | **Đã hoàn thành (`05ab33b`)** |
| **REV-06** | **HUMAN VERIFIED PASS** | Người tiếp quản đã trực tiếp kiểm tra Bug #7 trên trình duyệt và xác nhận lúc `2026-12-31 09:28+07:00` | **Human Verified PASS (`2026-12-31 09:28+07:00`)** |
| **REV-07** | **EVIDENCE PROVENANCE VERIFICATION** | Đã đối chiếu nguồn gốc `cr-legacy-orders.png` và `cr-main-migrated-orders.png` và tổng hợp tại `docs/evidence/README.md` (`05ab33b`) | **Đã hoàn thành (`05ab33b`)** |
| **REV-08** | **VERIFICATION LOG FOLLOW-UP** | Đã đối chiếu `transcript.jsonl` về exit code 1 của lần chạy floating-point parity đầu tiên (chi tiết bên dưới) | **Verified** |

---

## 2. Implementation Decisions (REV-01 & REV-02)

### REV-01 (`server.js` — `hasValidExpressCheck` & existing-column check)
- **Cách xác minh `DEFAULT 0`:** Đọc `expressCol.dflt_value` từ `PRAGMA table_info(orders)`, trim khoảng trắng và cặp ngoặc đơn bao ngoài (`DEFAULT 0` hoặc `DEFAULT (0)`) và yêu cầu bằng `'0'`.
- **Cách xác minh `CHECK (express IN (0, 1))`:** Đọc `sql` của bảng `orders` từ `sqlite_master` (`read-only`, không dùng write probe trên startup production):
  1. Loại bỏ comment SQL (`-- ...` và `/* ... */`) để tránh bị đánh lừa bởi comment.
  2. Tách các mệnh đề cấp cao nhất trong `CREATE TABLE orders (...)` theo dấu phẩy ở độ sâu ngoặc `0`.
  3. Chỉ xét mệnh đề cột `express` hoặc table-level `CHECK (...)`, trích xuất nội dung trong ngoặc cân bằng của `CHECK (...)`, chuẩn hóa khoảng trắng/chữ thường/identifier quotes (`"`, `` ` ``, `[...]`), và chấp nhận các biểu thức tương đương chuẩn: `express in(0,1)`, `express in(1,0)`, `express=0 or express=1`, `express=1 or express=0`.
- **Định dạng được hỗ trợ:** `INTEGER NOT NULL DEFAULT 0` / `DEFAULT (0)`, viết hoa/thường tùy ý, khoảng trắng và dấu ngoặc quanh biểu thức `CHECK`, column-level hoặc table-level `CHECK`.
- **Giới hạn của phương pháp:** Sử dụng phân tích cú pháp có cấu trúc cho các dạng DDL chuẩn thay vì full SQLite AST parser hoặc runtime write probe; biểu thức toán học lạ tương đương (như `express * express = express`) sẽ bị từ chối an toàn thay vì chấp nhận nhầm.
- **Bảo toàn dữ liệu:** Toàn bộ kiểm tra là read-only (`PRAGMA table_info`, `SELECT sql FROM sqlite_master`), không chỉnh sửa, rebuild hoặc reseed dữ liệu hiện hữu khi gặp schema không tương thích.

### REV-02 (`server.js` — `day(n, baseDate = new Date())`)
- Tạo bản sao `new Date(baseDate.getTime())` để không mutate `baseDate`.
- Trong `POST /api/orders`, lấy `var now = new Date();` một lần duy nhất và truyền cho cả `day(0, now)` (`today`) lẫn `day(2, now)` (`pickup` khi không gấp).
- Giữ nguyên local timezone semantics, định dạng `YYYY-MM-DD`, hành vi `delivered_date`, `/api/report`, và dữ liệu lịch sử.

---

## 3. TDD RED → GREEN Evidence

- **Test suite mới:** [test/review-regressions.test.js](../test/review-regressions.test.js) (`11` test mới: `SCHEMA-01..07`, `3` deterministic fake-clock boundary tests dùng `--import` preload trên isolated child process, `1` express cancellation test).
- **RED (`docs/evidence/review-red.txt`):**
  - Lệnh: `npm test` (chạy trên `server.js` trước khi sửa Phase 10).
  - Exit code: `1` | Total: `37` (`6` suites) | **PASS: `33`**, **FAIL: `4`**, **Skipped: `0`**.
  - 4 failures chứng minh đúng findings:
    - `SCHEMA-02` (thiếu `DEFAULT 0` trên bảng có dữ liệu): startup đã nhận thay vì từ chối (`true !== false`).
    - `SCHEMA-03` (`DEFAULT 1`): startup đã nhận thay vì từ chối (`true !== false`).
    - `SCHEMA-04` (thiếu `CHECK`): startup đã nhận thay vì từ chối (`true !== false`).
    - `REV-02` midnight rollover (`2026-12-31 23:59:59.999` + `2ms` ở lần gọi `Date` thứ 2): `receivedDate = '2026-12-31'`, nhưng **`pickupDate = '2027-01-03' !== '2027-01-02'`**.
- **GREEN (`docs/evidence/review-green.txt`, `docs/evidence/review-build.txt`):**
  - `npm test`: Exit code `0`, **`37/37` PASS**, `0` FAIL, `0` skipped.
  - `npm run build`: Exit code `0` (`845ms`).
  - `git diff --check`: Exit code `0`.
- **Isolated Runtime Verification (`docs/evidence/review-isolated-verification.txt`):**
  - Đã kiểm tra server cô lập trên cổng `4316` với DB tạm trong `%TEMP%` (API + Browser Agent UI smoke test `UI Smoke P10`), sau đó dừng server và xóa sạch thư mục tạm.

---

## 4. REV-07 & REV-08 Follow-up Findings

### REV-07 — Evidence Provenance (`cr-legacy-orders.png` vs `cr-main-migrated-orders.png`)
- **Kết quả kiểm tra file gốc của hai Browser Subagent:**
  - `cr-legacy-orders.png` (`182.082` bytes, SHA-256 `C574926A922F1F4EF5BDBB65159422E0B5E439764EC5AB3DDA31C4102C91BE42`) được sao chép lúc `08:14:49` từ artifact gốc `c07503cd-6311-4d38-85c5-ad23c43d4bfe\.system_generated\steps\18\media_0.png` (tạo lúc `08:12:39` khi test isolated server cổng `4315`).
  - `cr-main-migrated-orders.png` (`182.082` bytes, SHA-256 `C574926A922F1F4EF5BDBB65159422E0B5E439764EC5AB3DDA31C4102C91BE42`) được sao chép lúc `08:23:10` từ artifact gốc `3c6c7979-cb5f-4074-8089-c0f6a0eddf13\.system_generated\steps\27\media_0.png` (tạo lúc `08:21:23` khi smoke test main server cổng `4310`).
- **Kết luận:** Hai ảnh được chụp bởi **hai phiên browser subagent độc lập tại hai thời điểm khác nhau trên hai cổng khác nhau**, nhưng vì cả hai render cùng một React bundle (`index-BYwW-GFL.js`), cùng viewport, cùng 6 phiếu legacy (`#6..#1`), cùng ngày (`31/12/2026`), và trên DOM trang web không hiển thị số cổng hay đường dẫn DB nên ảnh PNG đầu ra giống hệt nhau ở mức byte. Không sửa hoặc thay thế ảnh.

### REV-08 — Investigation of Phase 9 First Parity Command Exit Code 1
- **Bằng chứng từ `transcript.jsonl` (dòng 323–325):**
  - Lệnh thứ nhất (`08:28:00+07:00`) chạy `node --input-type=module -e '...'` thoát với `exit_code: 1`, `SyntaxError: missing ) after argument list` tại `console.log(TOTAL_TESTED:, ...)`.
  - Nguyên nhân xác định: **Lỗi PowerShell quoting** (PowerShell làm mất cặp dấu nháy kép `"` bên trong tham số `-e` truyền cho Node.js), **không phải** pricing mismatch hay assertion failure.
  - Ngay sau đó (`08:28:11+07:00`), lệnh chạy lại qua stdin (`@' ... '@ | node --input-type=module`) thoát với `exit_code: 0` và kết quả `TOTAL_TESTED: 60000 MISMATCHES: 0`.

---

## 5. Remaining Debt, Completed Follow-up & Review-Fix Commit

- **Remaining Technical Debt:** Automated frontend DOM testing (`REV-03` phần UI), legacy validation/body-size/double-submit (`REV-04`), trùng lặp `calc` (`D-03`), thiếu `Content-Type` ở `POST` frontend, chưa hiển thị `deliveredDate`, thiếu `id`/`name` input, thiếu `favicon.ico`.
- **Human Verification (`REV-06`):** Người tiếp quản đã tự kiểm tra trực tiếp Bug #7 trên trình duyệt và xác nhận **PASS** lúc `2026-12-31 09:28+07:00`.
- **Phase 11 & Hygiene Status:** Đã hoàn thành cập nhật toàn diện `README.md`, `docs/handover.md`, `docs/delegation-log.md`, `docs/evidence/README.md`, `docs/submission-checklist.md` tại commit `05ab33b` (cùng `.gitignore` tại `c553be8` và đồng bộ trạng thái cuối tại commit đồng bộ trạng thái bàn giao cuối).
- **Review-Fix Commit (Gate G9 CLOSED):**
  - Commit: `7594abdf85d05b8990714dc1c1082d118564201f` (`fix(orders): harden schema validation and date consistency`)
  - Files: `server.js`, `test/review-regressions.test.js`
