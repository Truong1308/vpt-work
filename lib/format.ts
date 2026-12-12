export const TZ = () => process.env.APP_TIMEZONE || 'Asia/Ho_Chi_Minh';

/** YYYY-MM-DD theo múi giờ ứng dụng */
export function ymd(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
export function addDays(s: string, n: number): string {
  const d = new Date(s + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function monthStart(s: string) { return s.slice(0, 8) + '01'; }
export function weekStart(s: string) {
  const d = new Date(s + 'T00:00:00Z');
  const wd = (d.getUTCDay() + 6) % 7; // thứ 2 = 0
  return addDays(s, -wd);
}
export function lastDayOfMonth(s: string) {
  const d = new Date(s.slice(0, 8) + '01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}
export function dmy(s: string) { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; }

export function money(n: number, currency = 'VND') {
  if (n == null || isNaN(n)) return '–';
  const zero = ZERO_DECIMAL.has(currency);
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: zero ? 0 : 2, minimumFractionDigits: zero ? 0 : 2 }).format(n) + (currency === 'VND' ? ' ₫' : ' ' + currency);
}
export function short(n: number) {
  if (Math.abs(n) >= 1e9) return (n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tỷ';
  if (Math.abs(n) >= 1e6) return (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tr';
  return Math.round(n).toLocaleString('vi-VN');
}
export function num(n: number, d = 1) { return n.toLocaleString('vi-VN', { maximumFractionDigits: d }); }
export function dt(ms: number) {
  return new Intl.DateTimeFormat('vi-VN', { timeZone: TZ(), dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms));
}

/** Tiền tệ không có phần lẻ: Meta trả số tiền theo đơn vị nhỏ nhất, các tiền này hệ số 1, còn lại hệ số 100 */
export const ZERO_DECIMAL = new Set(['VND', 'JPY', 'KRW', 'IDR', 'CLP', 'COP', 'CRC', 'HUF', 'ISK', 'PYG', 'TWD']);
export function fromMinor(v: string | number | undefined, currency: string) {
  const n = Number(v || 0);
  return ZERO_DECIMAL.has(currency) ? n : n / 100;
}

export const ACCOUNT_STATUS: Record<number, string> = {
  1: 'Hoạt động', 2: 'Bị vô hiệu hoá', 3: 'Nợ thanh toán', 7: 'Đang xét duyệt rủi ro',
  8: 'Chờ thanh toán', 9: 'Trong thời gian ân hạn', 100: 'Sắp đóng', 101: 'Đã đóng',
  201: 'Hoạt động', 202: 'Đã đóng',
};
export const CAMPAIGN_STATUS: Record<string, string> = {
  ACTIVE: 'Đang chạy', PAUSED: 'Tạm dừng', CAMPAIGN_PAUSED: 'Tạm dừng', ADSET_PAUSED: 'Tạm dừng',
  DELETED: 'Đã xoá', ARCHIVED: 'Lưu trữ', IN_PROCESS: 'Đang xử lý', WITH_ISSUES: 'Có lỗi',
  DISAPPROVED: 'Bị từ chối', PENDING_REVIEW: 'Đang duyệt', PENDING_BILLING_INFO: 'Thiếu thanh toán',
};
