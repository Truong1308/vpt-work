// Tạo file .env.local với khoá mã hoá ngẫu nhiên. Chạy một lần: npm run setup-env
import fs from 'node:fs';
import crypto from 'node:crypto';
const file = '.env.local';
if (fs.existsSync(file)) {
  console.log('.env.local đã tồn tại, giữ nguyên (đừng đổi ENCRYPTION_KEY, nếu không sẽ mất token đã lưu).');
  process.exit(0);
}
const key = crypto.randomBytes(32).toString('base64');
fs.writeFileSync(file, `# KHÔNG chia sẻ file này. Mất khoá = không giải mã được token đã lưu.
ENCRYPTION_KEY=${key}
# Phiên bản Graph API của Meta
META_API_VERSION=v25.0
# (Tuỳ chọn) App Secret của app Meta, để gửi appsecret_proof
META_APP_SECRET=
# Số phút giữa 2 lần tự đồng bộ
SYNC_INTERVAL_MINUTES=30
# Múi giờ dùng để tính "hôm nay"
APP_TIMEZONE=Asia/Ho_Chi_Minh
# Tự khoá phiên sau bao nhiêu phút không thao tác
IDLE_LOCK_MINUTES=10
`);
console.log('Đã tạo .env.local với ENCRYPTION_KEY mới. Hãy sao lưu file này ở nơi an toàn.');
