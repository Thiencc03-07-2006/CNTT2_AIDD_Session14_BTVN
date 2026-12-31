# Giặt Là Cô Ba

Phần mềm quản lý phiếu giặt nội bộ cho tiệm **Giặt Là Cô Ba**, cho phép nhân viên quầy tiếp nhận phiếu mới (thường và giặt gấp), tính tiền tự động, tìm kiếm/lọc danh sách, cập nhật trạng thái xử lý và xem thống kê doanh thu trong ngày.

## Công nghệ sử dụng

- **Frontend:** React `19.1.1`, Vite `7.1.5` (`@vitejs/plugin-react` `5.0.2`)
- **Backend:** Node.js (`node:http`, `node:sqlite` `DatabaseSync`)
- **Cơ sở dữ liệu:** SQLite (mặc định `shop.db`, không commit tệp `.db` lên Git)
- **Kiểm thử:** `node:test` và `node:assert/strict` tích hợp sẵn của Node.js
- **Phiên bản Node.js:** Yêu cầu tối thiểu `>=22.13.0` (theo `package.json`); đã kiểm thử thực tế trên Node.js `v26.15.0` và npm `11.21.3`.

## Cài đặt và chạy ứng dụng

```bash
npm install
npm test
npm run build
npm start
```

- Địa chỉ mặc định sau khi chạy `npm start`: `http://localhost:4310`
- Lưu ý: `server.js` phục vụ giao diện đã build từ thư mục `dist/`. Cần chạy `npm run build` trước `npm start`.
- Chế độ phát triển frontend (`package.json` & `vite.config.js`): `npm run dev` (chạy Vite dev server tại cổng `4311` và proxy `/api` sang `http://localhost:4310`).

## Cấu hình môi trường

- `PORT`: Cổng HTTP lắng nghe của server (mặc định `4310`).
- `DB_PATH`: Đường dẫn tệp cơ sở dữ liệu SQLite (mặc định `shop.db` tại thư mục gốc dự án).

Ví dụ chạy trên Windows PowerShell với cấu hình riêng:

```powershell
$env:PORT = "4310"
$env:DB_PATH = ".\shop.db"
npm start
```

## Quy tắc nghiệp vụ

| Dịch vụ (`service`) | Tên hiển thị | Đơn giá |
|---|---|---|
| `wash` | Giặt | `15.000 đ/kg` |
| `wash_dry` | Giặt sấy | `20.000 đ/kg` |
| `wash_iron` | Giặt ủi | `30.000 đ/kg` |

- **Giảm giá theo khối lượng:** Giảm **10%** cho các đơn có khối lượng từ **5 kg trở lên** (`weight >= 5`).
- **Giặt gấp (`express`):** Phụ thu thêm **30%** cộng **sau khi** đã áp dụng giảm giá theo khối lượng (nếu có).
- **Làm tròn:** Làm tròn bằng `Math.round()` một lần ở bước tính cuối cùng (`total` lưu số nguyên đồng).
  - Ví dụ: `3 kg` Giặt sấy thường = `60.000 đ`; `3 kg` Giặt sấy gấp = `78.000 đ`; `5 kg` Giặt sấy thường = `90.000 đ`; `5 kg` Giặt sấy gấp = `117.000 đ`.
- **Ngày hẹn trả (`pickupDate`):**
  - Phiếu thường (`express: false`): hẹn trả sau **2 ngày** kể từ ngày nhận.
  - Phiếu gấp (`express: true`): hẹn trả **trong ngày nhận** (`pickupDate === receivedDate`).
- **Bảo toàn dữ liệu cũ:** Các phiếu đã lưu trước khi có chức năng giặt gấp mặc định `express = false`, giữ nguyên giá tiền và ngày hẹn trả lịch sử.

## Vòng đời và trạng thái phiếu

- `received` (*Mới nhận*) → `washing` (*Đang giặt*) hoặc `cancelled` (*Đã huỷ*)
- `washing` (*Đang giặt*) → `ready` (*Chờ trả*)
- `ready` (*Chờ trả*) → `delivered` (*Đã trả*, gán `deliveredDate` bằng ngày trả thực tế)
- `delivered` và `cancelled` là hai trạng thái kết thúc (không chuyển tiếp được nữa).

## Tổng quan API

- `GET /api/orders?q=&status=`: Trả danh sách phiếu sắp xếp theo `id DESC`, hỗ trợ tìm theo tên/SĐT (`q`) và lọc trạng thái (`status`). Mỗi phần tử gồm `id`, `customer`, `phone`, `service`, `weight`, `total`, `status`, `receivedDate`, `pickupDate`, `deliveredDate`, `express` (boolean).
- `POST /api/orders`: Tạo phiếu mới với `{ customer, phone, service, weight, express? }`.
  - Validate `customer` không rỗng, `phone` 10 chữ số bắt đầu bằng `0`, `service` thuộc `wash | wash_dry | wash_iron`, `0 < weight <= 100`.
  - `express`: tùy chọn, bỏ trống mặc định `false`. Chỉ chấp nhận giá trị boolean (`true`/`false`); các kiểu dữ liệu khác (`null`, số, chuỗi, mảng, object) trả HTTP `400`.
- `POST /api/orders/:id/status`: Chuyển trạng thái `{ status }` theo luồng hợp lệ (`200`, hoặc `404` / `409` nếu không tồn tại / chuyển sai).
- `GET /api/report?date=YYYY-MM-DD`: Trả `{ date, count, revenue }` tổng hợp các phiếu ở trạng thái `delivered` có `deliveredDate` trùng ngày truy vấn (mặc định hôm nay).

## Cơ sở dữ liệu

- Bảng SQLite `orders` gồm 11 cột:
  `id`, `customer`, `phone`, `service`, `weight`, `total`, `status`, `received_date`, `pickup_date`, `delivered_date`, `express INTEGER NOT NULL DEFAULT 0 CHECK (express IN (0, 1))`.
- **Khởi tạo mới:** Tự tạo bảng 11 cột và seed 4 phiếu mẫu (`express = 0`) nếu bảng đang rỗng.
- **Nâng cấp DB cũ (migration):** Khi khởi động trên DB cũ 10 cột chưa có `express`, server tự chạy `ALTER TABLE ... ADD COLUMN express INTEGER NOT NULL DEFAULT 0 CHECK (express IN (0, 1))` trong transaction, giữ nguyên toàn bộ giá, ngày và bản ghi cũ.
- **Kiểm tra tương thích schema:** Nếu cột `express` đã tồn tại nhưng không đạt đủ `INTEGER`, `NOT NULL`, `DEFAULT 0` và `CHECK (express IN (0, 1))`, server từ chối khởi động để tránh hỏng dữ liệu.
- **Sao lưu:** Khuyến nghị dừng server và sao lưu tệp `.db` ra ngoài thư mục Git trước khi nâng cấp. Không đưa tệp `.db` hoặc bản sao lưu vào Git.

## Kiểm thử

Chạy toàn bộ `37` automated tests (mỗi test dùng thư mục tạm, cổng riêng và cơ sở dữ liệu SQLite cô lập):

```bash
npm test
```

Bao gồm:
- `test/order-pricing.test.js` (`5` tests): Kiểm thử hồi quy lỗi giảm giá mốc 5 kg (Bug #7).
- `test/express-orders.test.js` (`21` tests): Kiểm thử giá giặt gấp, làm tròn, validation `express`, ngày hẹn trả, migration DB cũ, `CHECK` constraint, tìm kiếm, lọc, chuyển trạng thái và báo cáo doanh thu.
- `test/review-regressions.test.js` (`11` tests): Kiểm thử tương thích schema `express` (`SCHEMA-01..07`), fake-clock qua nửa đêm / cuối tháng / cuối năm / năm nhuận, và huỷ phiếu gấp.

*(Lưu ý: Kiểm thử tự động hiện bao phủ tầng backend/API/DB; chưa có automated frontend DOM test suite, giao diện được kiểm chứng qua thao tác trình duyệt thực tế.)*

## Giới hạn đã biết

- Chưa có cơ chế xác thực người dùng / phân quyền.
- Chưa có giới hạn dung lượng request body trên HTTP server và chưa có khóa chống bấm đúp nút lưu trên UI.
- Logic tính giá tạm tính trên frontend và thành tiền trên backend hiện vẫn đặt song song tại `src/App.jsx` và `server.js`.
- Chưa có tính năng in phiếu, sửa/xóa phiếu đã tạo, hoặc xuất CSV (đã bỏ từ lịch sử commit trước khi tiếp quản).
- Dự án ở mức độ ứng dụng quản lý nội bộ phục vụ bài tập, không tuyên bố đạt chứng nhận bảo mật production.

## Tài liệu bàn giao

- [Tài liệu bàn giao tổng hợp](docs/handover.md)
- [Nhật ký giao việc cho AI](docs/delegation-log.md)
- [Danh mục bằng chứng kiểm chứng](docs/evidence/README.md)
- [Bảng đối chiếu tiêu chí nộp bài](docs/submission-checklist.md)
- [Kế hoạch Change Request Giặt gấp](docs/change-request-plan.md)
- [Báo cáo Independent Code Review](docs/independent-review.md) & [Báo cáo xử lý Review](docs/review-resolution.md)
