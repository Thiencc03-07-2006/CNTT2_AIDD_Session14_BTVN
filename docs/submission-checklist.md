# Bảng đối chiếu tiêu chí bài tập (Requirement Traceability Matrix)

Đối chiếu toàn bộ yêu cầu của bài tập AIDD Session 14 (**Giặt Là Cô Ba**) với kết quả thực tế.

| ID | Yêu cầu | Trạng thái | Bằng chứng | Commit | Nguồn xác minh | Việc còn lại |
|---|---|---|---|---|---|---|
| REQ-01 | Bảo toàn `.git` và 3 commit lịch sử gốc (`450ca41`, `23a5bc9`, `e4b4927`) | **PASS** | `git log --all` giữ nguyên tác giả `Tuan Pham` | `450ca41..e4b4927` | CLI / Git | Không |
| REQ-02 | Khởi tạo workspace, Node.js `>=22.13.0`, cài đặt, build & khởi động | **PASS** | Node `v26.15.0`, `npm install`, `npm run build`, `npm start` (`:4310`) | N/A | CLI / Human G0 | Không |
| REQ-03 | Đọc hiểu codebase trước khi sửa code | **PASS** | `docs/handover.md` (Phase 1 discovery, file & line refs) | N/A | Agent + Human G0 | Không |
| REQ-04 | Vẽ ít nhất 3 sơ đồ Mermaid phản ánh kiến trúc/luồng/trạng thái | **PASS** | System Architecture, Order Creation Sequence, Order Lifecycle trong `docs/handover.md` | `05ab33b` | Agent (kiểm tra tĩnh) | Không |
| REQ-05 | Người học trực tiếp đối chiếu ít nhất 3 điều agent nói | **PASS** | `MV-01`, `MV-02`, `MV-05` xác nhận PASS ở G1 (`docs/delegation-log.md`) | `05ab33b` | **Human Verification** | Không |
| REQ-06 | Soát lỗi `README.md` cũ và ghi vào tài liệu bàn giao | **PASS** | README Audit Matrix (16 mục) trong `docs/handover.md` & `README.md` mới | `05ab33b` | Agent + Human G1 | Không |
| REQ-07 | Tái hiện Bug #7 trên trình duyệt thật (trước khi sửa, có screenshot) | **PASS** | Browser Agent tái hiện (`docs/evidence/bug-07-before-save.png`, `docs/evidence/bug-07-after-save.png`), Technical Gate G2 PASS, và người tiếp quản xác nhận đã tự kiểm tra trực tiếp trên trình duyệt lúc `2026-12-31 09:28+07:00` | `05ab33b` (+ commit đồng bộ trạng thái bàn giao cuối) | Browser Agent + **Human Verification (`2026-12-31 09:28+07:00`)** | Không |
| REQ-08 | Viết regression test trước khi sửa và chứng minh test RED rồi GREEN | **PASS** | `test/order-pricing.test.js`, `bug-07-red.txt` (`2 PASS / 3 FAIL`), `bug-07-green.txt` (`5/5 PASS`) | `59aac16` | Automated `node --test` + G3/G4 | Không |
| REQ-09 | Commit riêng cho Bug fix #7 (giữ nguyên contract & dữ liệu lịch sử) | **PASS** | Commit `59aac16` (`server.js`, `package.json`, `test/order-pricing.test.js`), `#4` giữ `100.000 đ` | `59aac16` | Git + SQLite read-only | Không |
| REQ-10 | Lập kế hoạch Change Request Giặt gấp và được phê duyệt trước khi làm | **PASS** | `docs/change-request-plan.md` (`D-01..D-05` approved tại G5) | `05ab33b` | Human G5 | Không |
| REQ-11 | Sao lưu `shop.db` trước khi chạy bản mới trên dữ liệu cũ & xác minh restore | **PASS** | `../backups/shop.db.pre-cr.20261231-080957.bak` (`D98A8D41...`), `cr-backup-verification.txt` | N/A (ngoài repo) | Agent + SQLite read-only | Không |
| REQ-12 | Triển khai Giặt gấp & migration DB cũ không mất/đổi dữ liệu lịch sử | **PASS** | Migration `11` cột, `6` dòng cũ `express=0`, `fp10_16=881554a8...`, `cr-main-*.png` | `35f2169` | Automated `26/26` + Browser Agent + SQLite | Không |
| REQ-13 | Commit riêng cho Change Request | **PASS** | Commit `35f2169` (`server.js`, `src/App.jsx`, `src/style.css`, `test/express-orders.test.js`) | `35f2169` | Git + G7 | Không |
| REQ-14 | Mở hội thoại mới thực hiện Independent Code Review (chỉ báo cáo) | **PASS** | `docs/independent-review-handoff.md`, `docs/independent-review.md` (`PASS WITH FINDINGS`) | `05ab33b` | Independent AI Session | Không |
| REQ-15 | Phê duyệt xử lý các finding (`G8`) & triển khai khắc phục có kiểm chứng | **PASS** | `docs/review-resolution.md`, commit `7594abd` (`REV-01..03`), `37/37` PASS, `final-runtime-verification.txt` | `7594abd`, `05ab33b` | Human G8/G9 + Automated `37/37` | Không |
| REQ-16 | Hoàn thiện tài liệu bàn giao `docs/handover.md` & cập nhật `README.md` | **PASS** | `README.md`, `docs/handover.md` đồng bộ toàn bộ trạng thái cuối | `05ab33b` (+ commit đồng bộ trạng thái bàn giao cuối) | Agent + Human G10 | Không |
| REQ-17 | Hoàn thiện nhật ký giao việc `docs/delegation-log.md` trung thực | **PASS** | `docs/delegation-log.md` (13 lượt giao việc thực tế, đầy đủ Gate G0–G10 & công bố GitHub) | `05ab33b`, `c553be8` (+ commit đồng bộ trạng thái bàn giao cuối) | Agent + Human G10 | Không |
| REQ-18 | Lưu đầy đủ bằng chứng kiểm thử & ảnh chụp trong `docs/evidence/` | **PASS** | 32 tệp bằng chứng + `docs/evidence/README.md` | `05ab33b` | Agent | Không |
| REQ-19 | Toàn bộ automated tests, production build & fresh checkout đạt PASS | **PASS** | `npm test` `37/37` PASS, `npm run build` PASS, fresh clone kiểm chứng ở Phase 12 & kiểm chứng lại ở rà soát cuối | `7594abd`, `05ab33b`, `c553be8` | Automated CLI | Không |
| REQ-20 | Công bố lên repository GitHub Public (`CNTT2_AIDD_Session14_BTVN`) | **PASS** | Đã tạo remote `origin` (`https://github.com/Thiencc03-07-2006/CNTT2_AIDD_Session14_BTVN.git`) và push `main` lên `origin/main` đến `c553be8` | `c553be8` (+ commit đồng bộ trạng thái bàn giao cuối) | Git CLI / `origin/main` | Push commit đồng bộ trạng thái bàn giao cuối lên `origin/main` |
