# VPT Work

Không gian làm việc riêng của bạn. Công việc đầu tiên: **FB Ads Control**, kiểm soát quảng cáo Facebook, quản lý shop và lập hoá đơn thanh toán theo tuần, theo tháng.

## Cài đặt trên Windows (làm một lần)

1. Cài **Node.js 22 LTS (bản 22.13 trở lên) hoặc Node.js 24** từ https://nodejs.org
2. Mở thư mục này, bấm chuột phải vào khoảng trống, chọn **Open in Terminal**, rồi gõ:
   ```
   npm install
   npm run setup-env
   npm run build
   ```
   Lệnh `setup-env` tạo file `.env.local` chứa khoá mã hoá. **Sao lưu file này** ở nơi an toàn: mất nó thì không giải mã được token đã lưu.
3. Chạy website: bấm đúp `start.bat` (hoặc gõ `npm start`).
4. Mở trình duyệt vào **http://localhost:3000**. Lần đầu sẽ tạo tài khoản quản trị và bật xác thực 2 bước bằng Google Authenticator.

Website chỉ nghe ở `127.0.0.1`, nên chỉ máy này truy cập được. Muốn đưa lên mạng thì nên dùng VPS có HTTPS (hỏi Claude để được hướng dẫn).

## Kết nối Facebook

Vào **Cài đặt › Kết nối Meta**, dán token System User có quyền `ads_read` (hướng dẫn chi tiết có ngay trong trang). Website chỉ **đọc** số liệu, không sửa hay tiêu tiền quảng cáo. Dữ liệu tự đồng bộ mỗi 30 phút khi website đang chạy, hoặc bấm **Đồng bộ ngay**.

Chưa có token? Bấm **Nạp dữ liệu mẫu** để xem thử.

## Shop và hoá đơn

- **Shop**: mỗi shop là một danh mục gồm các chiến dịch của shop đó. Gán chiến dịch bằng tay, hoặc đặt *từ khoá* (vd: `lan hồ điệp`) để chiến dịch có tên chứa từ khoá tự vào shop.
- **Hoá đơn**: chọn shop, chọn kỳ (tuần trước, tháng trước, hoặc tự chọn ngày), chọn tất cả hoặc một số chiến dịch, rồi bấm Lập hoá đơn. Hoá đơn có chi tiết từng chiến dịch, chi tiêu từng ngày, phí dịch vụ, VAT và thông tin chuyển khoản. Bấm **In / Lưu PDF** để gửi cho chủ shop, hoặc **Chép nội dung gửi Zalo**.
- Phí dịch vụ (% hoặc cố định) và VAT đặt trong thông tin từng shop. Thông tin chuyển khoản đặt trong Cài đặt.
- Website giữ chi tiêu của 90 ngày gần nhất, nên hãy lập hoá đơn tháng trong vòng 2 tháng.

## Bảo mật

- Mật khẩu băm scrypt; đăng nhập bắt buộc 2FA; sai 5 lần khoá 15 phút.
- Token Meta, token Telegram và khoá 2FA mã hoá AES-256-GCM; khoá nằm trong `.env.local`, không nằm trong cơ sở dữ liệu.
- Phiên tự khoá sau 10 phút không thao tác. Nhật ký truy cập ở cuối trang Cài đặt.
- Dữ liệu nằm trong thư mục `data/`. Sao lưu cả `data/` và `.env.local`.

## Cấu hình (.env.local)

| Biến | Ý nghĩa |
|---|---|
| `ENCRYPTION_KEY` | Khoá mã hoá, không được đổi |
| `META_API_VERSION` | Phiên bản Graph API, mặc định `v25.0` |
| `META_APP_SECRET` | Tuỳ chọn, để gửi `appsecret_proof` |
| `SYNC_INTERVAL_MINUTES` | Phút giữa các lần tự đồng bộ |
| `APP_TIMEZONE` | Múi giờ, mặc định `Asia/Ho_Chi_Minh` |
| `IDLE_LOCK_MINUTES` | Phút không thao tác thì khoá |
| `COOKIE_SECURE` | Đặt `false` nếu truy cập qua địa chỉ http khác localhost |
