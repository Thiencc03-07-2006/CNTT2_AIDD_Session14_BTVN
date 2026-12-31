# Danh mục Bằng chứng Kiểm chứng (`docs/evidence/`)

Thư mục này lưu toàn bộ ảnh chụp màn hình và nhật ký kiểm thử thực tế thu thập qua từng giai đoạn bảo trì ứng dụng **Giặt Là Cô Ba**.

## 1. Kiểm tra an toàn công bố (Publication Safety)

- **Secrets / Tokens / Passwords / Private Keys / `.env`:** Không có (`0` phát hiện).
- **Database & Backup binaries (`*.db`, `*.bak`, `-wal`, `-shm`, `-journal`):** Không có trong `docs/` hoặc Git tree; toàn bộ backup được lưu bên ngoài Git repository.
- **Customer PII:** Toàn bộ phiếu kiểm thử (`Test Bug 07`, `Test Bug 07 Fixed`, `Test CR *`, `UI Smoke P10`) là dữ liệu tổng hợp (synthetic test data) với SĐT thử nghiệm (`09000000xx`, `0949000099`). 4 bản ghi đầu (`Anh Dũng`, `Chị Mai`, `Bác Tâm`, `Chị Hạnh` với SĐT `0901000111..444`) là dữ liệu mẫu tích hợp sẵn trong mã nguồn `server.js` từ commit gốc `23a5bc9`.
- **Raw Private Agent Transcripts:** Không đưa vào repository.
- **Ghi chú đường dẫn trong tệp log lịch sử:** Ba tệp log cũ (`cr-backup-verification.txt`, `cr-migration-verification.txt`, `cr-main-migration-verification.txt`) có ghi đường dẫn thư mục làm việc cục bộ của dự án (`D:\Doanh nghiep\...\homework-session-14\...`) để đối chiếu nguồn backup ngoài repo; không chứa đường dẫn thư mục cá nhân `C:\Users\...` hay thông tin đăng nhập. Các tệp log này được giữ nguyên vẹn để bảo toàn tính xác thực SHA-256 lịch sử.

## 2. Ghi chú xác minh nguồn gốc ảnh (REV-07 & Đính chính Phase 5)

- **`mv-01-app-overview.png`:** Kích thước thực tế là `127.985` bytes (`SHA-256: 2C43344C...`), khớp tuyệt đối với artifact gốc của Browser Agent Phase 2; con số `56.866` bytes trong báo cáo Phase 3 là sai sót ghi chép trước đó và đã được đính chính ở Phase 5/6.
- **`cr-legacy-orders.png` và `cr-main-migrated-orders.png`:** Hai ảnh này được chụp bởi hai phiên Browser Agent độc lập tại hai thời điểm khác nhau (`08:12:39` trên isolated server `:4315` và `08:21:23` trên main server `:4310`), nhưng vì cùng render một React bundle (`index-BYwW-GFL.js`), cùng viewport, cùng 6 phiếu legacy (`#6..#1`), cùng ngày (`31/12/2026`), và trên DOM không hiển thị số cổng hay đường dẫn DB nên đầu ra PNG trùng byte (`182.082` bytes, `SHA-256: C574926A...`).

## 3. Bảng tổng hợp Evidence (32 tệp)

| Tên tệp | Phase | Mục đích | Nguồn | Môi trường / Cổng | Phân loại | Kích thước (B) | SHA-256 | Liên quan |
|---|---|---|---|---|---|---:|---|---|
| `mv-01-app-overview.png` | Phase 2 | Giao diện & 4 phiếu mẫu ban đầu | Browser Agent | `http://localhost:4310` (pre-CR) | Agent | 127.985 | `2C43344CB0BEFE493E558925328F737BF131E571AC2CD9E54C4FB9C1E7CCF83C` | `MV-01`, `MV-02` |
| `bug-07-before-save.png` | Phase 3 | Form `Test Bug 07` 5 kg tạm tính `90.000 đ` | Browser Agent | `http://localhost:4310` (pre-fix) | Agent | 129.678 | `B1ABDE192E73D709644EA70C957EA2EE4FF5ADA92737AE71056EF8C83BE104CF` | Bug #7, `MV-03` |
| `bug-07-after-save.png` | Phase 3 | Phiếu `#5` lưu sai thành `100.000 đ` | Browser Agent | `http://localhost:4310` (pre-fix) | Agent | 160.402 | `7813BFEDFDC1377426DB4ACA421D5A88968016C451C9CB2BCDA472480756F864` | Bug #7, `MV-03` |
| `bug-07-red.txt` | Phase 4 | `npm test` RED (`2 PASS / 3 FAIL`, exit `1`) | `node --test` | Isolated temp DB & port | Automated | 3.073 | `FF112F061AB0FC7C15B9A8EA4F6FC2B714420CB111BCDFDEB4E840823606B576` | Bug #7 RED |
| `bug-07-green.txt` | Phase 5 | `npm test` GREEN (`5/5 PASS`, exit `0`) | `node --test` | Isolated temp DB & port | Automated | 712 | `4F786C6115FFD2824A890746F67C436A4FB714EBB7AFC8A014C3124DB78544F0` | Bug #7 GREEN |
| `bug-07-build.txt` | Phase 5 | `npm run build` PASS sau fix Bug #7 | `vite build` | Workspace build (`dist/`) | Automated | 594 | `35C30F9C41D5BA1D8B7C28A7CC3E345132EC17680F165C9D0EC14AC469F8A626` | Bug #7 Build |
| `bug-07-fixed-before-save.png` | Phase 5 | Form `#6 Test Bug 07 Fixed` tạm tính `90.000 đ` | Browser Agent | `http://localhost:4310` (`59aac16`) | Agent | 156.109 | `C0DAB321FD66E4053599D4F788D7595EB36FBCCF6ACB0558915301C7D78D6700` | Bug #7 Fixed |
| `bug-07-fixed-after-save.png` | Phase 5 | Phiếu `#6` lưu đúng `90.000 đ` | Browser Agent | `http://localhost:4310` (`59aac16`) | Agent | 186.769 | `7AE59CE982069033E4F25A505FE368EC79E8FB47059335764EEEA0DE7B6B80F4` | Bug #7 Fixed |
| `cr-backup-verification.txt` | Phase 7 | Backup SHA-256 & restore bản sao tạm `ok` | PowerShell / SQLite | Offline `shop.db` vs `.bak` | Agent | 4.556 | `3771D58BDEB9684C9310ED5419B254B6018B1D2CF118BF597F7E602A264C5B5D` | CR Backup |
| `cr-red.txt` | Phase 8A | `npm test` RED (`5 PASS / 21 FAIL`, exit `1`) | `node --test` | Isolated temp DB & port | Automated | 20.067 | `09A40538608C5E76234C82642EE3021AE3709398B41252E5F9D186BF744B3780` | CR RED |
| `cr-backend-green.txt` | Phase 8B | `npm test` Backend GREEN (`26/26 PASS`) | `node --test` | Isolated temp DB & port | Automated | 3.004 | `0F07E24B9C0F9180D052BECB400938FBE8A93BBA89BC39AFEAB846A35B8620C6` | CR Backend |
| `cr-full-green.txt` | Phase 8C | `npm test` Full GREEN (`26/26 PASS`) | `node --test` | Isolated temp DB & port | Automated | 3.003 | `E5650E55D7816AD2D9C4AA5B51C01064DE2449BE21E415C1AB3EBD55BE3441B9` | CR Full GREEN |
| `cr-build.txt` | Phase 8C | `npm run build` PASS sau sửa UI CR | `vite build` | Workspace build (`dist/`) | Automated | 594 | `6A51F22298280315D6281C9773B07E51D394CA750E37494E131534BC2D7CAFFD` | CR Build |
| `cr-migration-verification.txt` | Phase 8D | Kiểm chứng migration & restart idempotency | Agent / SQLite | Isolated `:4315` (`shop-test.db`) | Agent | 952 | `7E7261EF112E1274DD6F371811434AABB89F684823D0773BC57E0A087C53DF0B` | CR Migration |
| `cr-legacy-orders.png` | Phase 8D | 6 phiếu legacy không nhãn `GẤP` (cô lập) | Browser Agent | `http://localhost:4315` (isolated) | Agent | 182.082 | `C574926A922F1F4EF5BDBB65159422E0B5E439764EC5AB3DDA31C4102C91BE42` | `CR-04`, `CR-05`, `REV-07` |
| `cr-normal-before-save.png` | Phase 8D | Form phiếu thường `5 kg` tạm tính `90.000 đ` | Browser Agent | `http://localhost:4315` (isolated) | Agent | 184.294 | `4A905B3DD5B53CE5F8497343DFAB7DAEFE9C892D425A8AEE00C341304C755C9B` | `CR-01` |
| `cr-normal-after-save.png` | Phase 8D | Phiếu `#7` lưu `90.000 đ`, hẹn `+2` ngày | Browser Agent | `http://localhost:4315` (isolated) | Agent | 214.907 | `96009FA1498EA3EC547F83C8DD692F69B5AFF4039E2806E7263F7A828D0E651F` | `CR-01`, `CR-03` |
| `cr-express-3kg-before-save.png` | Phase 8D | Form gấp `3 kg` tạm tính `78.000 đ` | Browser Agent | `http://localhost:4315` (isolated) | Agent | 217.649 | `A8C13C44E037FAB036D1F4F2A39C8CB7B79FF751C439003144DF2C53F202C07E` | `CR-02` |
| `cr-express-3kg-after-save.png` | Phase 8D | Phiếu `#8` lưu `78.000 đ`, nhãn `GẤP`, hẹn trong ngày | Browser Agent | `http://localhost:4315` (isolated) | Agent | 242.556 | `836AEDF808621C8D4FD8AF688D30546711EA3EE8CAF3254A5780102C4E16236A` | `CR-02`, `CR-03`, `CR-04` |
| `cr-express-5kg-before-save.png` | Phase 8D | Form gấp `5 kg` tạm tính `117.000 đ` | Browser Agent | `http://localhost:4315` (isolated) | Agent | 245.131 | `654E9BFB8B5CDB3827EF145EA38B5520856ECCD2C1E870EE911BFA567C84FBE3` | `CR-02` |
| `cr-express-5kg-after-save.png` | Phase 8D | Phiếu `#9` lưu `117.000 đ`, nhãn `GẤP`, hẹn trong ngày | Browser Agent | `http://localhost:4315` (isolated) | Agent | 269.373 | `A98F1E0B81D811C22A66140BEEEEF151A98FCEE3883FB5293F63381D90FD9CC3` | `CR-02`, `CR-03`, `CR-04` |
| `cr-pre-migration-test.txt` | G6 | `npm test` (`26/26`), `build`, `diff --check` trước migration | Automated | Isolated test DB & build | Automated | 3.591 | `058CCCEC46CFDCEB5C4999508A81B50304A4946597AA96551CB285BCC7D1B0FF` | Pre-migration Gate |
| `cr-main-migration-verification.txt` | G6 | Log migration `shop.db` chính, restart & smoke test | Agent / SQLite | `http://localhost:4310` (`35f2169`) | Agent | 2.181 | `D34BBF5BDC2CABCDD101C4B03B76722960A04E04E29C0F91A8D9A1635B1A47C5` | Main Migration |
| `cr-main-migrated-orders.png` | G6 | 6 phiếu legacy trên `:4310` sau migration (chỉ đọc) | Browser Agent | `http://localhost:4310` (`35f2169`) | Agent | 182.082 | `C574926A922F1F4EF5BDBB65159422E0B5E439764EC5AB3DDA31C4102C91BE42` | `CR-05`, `REV-07` |
| `cr-main-express-preview.png` | G6 | Preview `5 kg` gấp = `117.000 đ` trên `:4310` (chưa lưu) | Browser Agent | `http://localhost:4310` (`35f2169`) | Agent | 182.919 | `9F24EE36EB1C8BCE106F551D453EEB895441C2AD9A1698556C43EC9FFEB55EC0` | `CR-02`, `CR-05` |
| `review-red.txt` | Phase 10 | `npm test` RED (`33 PASS / 4 FAIL`, exit `1`) | `node --test` | Isolated temp DB & fake clock | Automated | 8.401 | `3B62BE28D007DF64BA781AB54D9F1E3EFD04EDB2B6BABE2A051F1BEC278EDB62` | `REV-01`, `REV-02` |
| `review-green.txt` | Phase 10 | `npm test` GREEN (`37/37 PASS`, exit `0`) | `node --test` | Isolated temp DB & fake clock | Automated | 4.558 | `143DA3F675A5CE1B2EF1F7A0706F954843B5973D4B2CD579B88EA241B3FA541E` | `REV-01..03` |
| `review-build.txt` | Phase 10 | `npm run build` PASS sau sửa Phase 10 | `vite build` | Workspace build (`dist/`) | Automated | 594 | `A6A4B4F777BD50376302F5509326DFBA934D39552062CA4A086DB29D4BA494CC` | Phase 10 Build |
| `review-isolated-verification.txt` | Phase 10 | Kiểm chứng API + Browser UI trên server cô lập `:4316` | Agent + Browser | `http://localhost:4316` (isolated) | Agent | 1.677 | `7D7E738FEFC4F634D8D41B50C608905C7CC4DE7998EB444256AD9448C2907446` | Phase 10 Runtime |
| `final-main-orders.png` | Phase 10G9 | Giao diện `:4310` sau restart bản cuối `7594abd` | Browser Agent | `http://localhost:4310` (`7594abd`) | Agent | 158.873 | `443B25B444A6488C7A25462DFE90A022C98094080E286EA52CABB43F2496B72C` | Final Runtime |
| `final-main-preview.png` | Phase 10G9 | Live preview `5 kg` gấp = `117.000 đ` trên `7594abd` | Browser Agent | `http://localhost:4310` (`7594abd`) | Agent | 159.532 | `54EA0AF76910AD39AC571399968EC1A9D889E1AB896E1862A306C91BA8D6DDFA` | Final Runtime |
| `final-runtime-verification.txt` | Phase 10G9 | Log backup restart, startup, API & DB check sau `7594abd` | Agent / SQLite | `http://localhost:4310` (`7594abd`) | Agent | 2.190 | `72CCA5E052070F22A5EDE1D16E1C9CDC3CE6F28086BEAF120FAE4A88B8CB3026` | Final Runtime |
