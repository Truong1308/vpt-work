import { all, one, run } from './db';
import { addDays, lastDayOfMonth, monthStart, weekStart, ymd } from './format';
import { getSetting } from './db';

export function presetRange(p: string): [string, string] {
  const t = ymd();
  switch (p) {
    case 'this_week': return [weekStart(t), t];
    case 'last_week': { const s = addDays(weekStart(t), -7); return [s, addDays(s, 6)]; }
    case 'this_month': return [monthStart(t), t];
    case 'last_month': { const s = monthStart(addDays(monthStart(t), -1)); return [s, lastDayOfMonth(s)]; }
    default: return [addDays(t, -6), t];
  }
}

/** Các chiến dịch thuộc shop, kèm chi tiêu trong khoảng ngày */
export function campaignsForInvoice(clientId: number, from: string, to: string) {
  return all<any>(`
    SELECT c.id, c.name, c.account_id, a.name AS account_name, a.currency,
      COALESCE(SUM(i.spend), 0) AS spend, COALESCE(SUM(i.results), 0) AS results
    FROM campaigns c JOIN ad_accounts a ON a.id = c.account_id
    LEFT JOIN insights_daily i ON i.campaign_id = c.id AND i.date BETWEEN ? AND ?
    WHERE c.client_id = ?
    GROUP BY c.id
    ORDER BY spend DESC, c.name`, from, to, clientId);
}

export function createInvoice(o: { clientId: number; periodType: string; from: string; to: string; campaignIds: string[]; note?: string }) {
  const client = one<any>('SELECT * FROM clients WHERE id = ?', o.clientId);
  if (!client) throw new Error('Không tìm thấy shop');
  if (!o.campaignIds.length) throw new Error('Chưa chọn chiến dịch nào');
  if (o.from > o.to) throw new Error('Ngày bắt đầu phải trước ngày kết thúc');
  const ph = o.campaignIds.map(() => '?').join(',');
  const items = all<any>(`
    SELECT c.id AS campaign_id, c.name, a.name AS account_name, a.id AS account_id, a.currency,
      COALESCE(SUM(i.spend), 0) AS spend, COALESCE(SUM(i.results), 0) AS results
    FROM campaigns c JOIN ad_accounts a ON a.id = c.account_id
    LEFT JOIN insights_daily i ON i.campaign_id = c.id AND i.date BETWEEN ? AND ?
    WHERE c.id IN (${ph}) GROUP BY c.id ORDER BY a.name, spend DESC`, o.from, o.to, ...o.campaignIds);
  for (const it of items) it.adsets = adsetBreakdown(it.campaign_id, o.from, o.to);
  const dailyRows = all<{ date: string; spend: number }>(`
    SELECT date, SUM(spend) AS spend FROM insights_daily WHERE campaign_id IN (${ph}) AND date BETWEEN ? AND ?
    GROUP BY date ORDER BY date`, ...o.campaignIds, o.from, o.to);
  const daily: { date: string; spend: number }[] = [];
  for (let d = o.from; d <= o.to; d = addDays(d, 1)) daily.push({ date: d, spend: dailyRows.find((r) => r.date === d)?.spend || 0 });

  const currency = items[0]?.currency || 'VND';
  const spend = items.reduce((s, x) => s + x.spend, 0);
  const fee = client.fee_type === 'fixed' ? Number(client.fee_value) : (spend * Number(client.fee_value)) / 100;
  const vat = ((spend + fee) * Number(client.vat_percent)) / 100;
  const total = Math.round((spend + fee + vat) * 100) / 100;

  const ym = o.to.slice(0, 7).replace('-', '');
  const n = (one<{ n: number }>("SELECT COUNT(*) n FROM invoices WHERE number LIKE ?", `HD-${ym}-%`)?.n || 0) + 1;
  const number = `HD-${ym}-${String(n).padStart(3, '0')}`;
  const data = {
    client: { name: client.name, contact: client.contact },
    fee_type: client.fee_type, fee_value: client.fee_value, vat_percent: client.vat_percent,
    items, daily, note: o.note || client.note || '',
    seller: {
      name: getSetting('biz_name') || '', phone: getSetting('biz_phone') || '',
      bank_name: getSetting('bank_name') || '', bank_account: getSetting('bank_account') || '', bank_holder: getSetting('bank_holder') || '',
    },
  };
  const r = run(`INSERT INTO invoices (number, client_id, period_type, date_from, date_to, currency, spend, fee, vat, total, data_json, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    number, o.clientId, o.periodType, o.from, o.to, currency, spend, fee, vat, total, JSON.stringify(data), Date.now());
  return Number(r.lastInsertRowid);
}

/** Tính lại tổng từ dữ liệu hoá đơn (sau khi sửa) */
export const isManual = (x: any) => !x?.campaign_id || String(x.campaign_id).startsWith('manual_');
/** Dòng chiến dịch quảng cáo thật (từ Meta) */
export const adItems = (d: any) => (d.items || []).filter((x: any) => !isManual(x));
/** Dịch vụ / chi phí khác: không phải tiền quảng cáo, không tính vào chi tiêu theo ngày */
export const serviceLines = (d: any) => [
  ...(d.services || []),
  ...(d.items || []).filter(isManual).map((x: any) => ({ name: x.name, note: x.account_name || '', amount: Number(x.spend) || 0 })),
];

export function totals(d: any) {
  const spend = adItems(d).reduce((s: number, x: any) => s + (Number(x.spend) || 0), 0);
  const services = serviceLines(d).reduce((s: number, x: any) => s + (Number(x.amount) || 0), 0);
  const fee = d.fee_type === 'fixed' ? Number(d.fee_value) || 0 : (spend * (Number(d.fee_value) || 0)) / 100;
  const adj = (d.adjustments || []).reduce((s: number, x: any) => s + (Number(x.amount) || 0), 0);
  const vat = ((spend + services + fee + adj) * (Number(d.vat_percent) || 0)) / 100;
  return { spend, services, fee, adj, vat, total: Math.round((spend + services + fee + adj + vat) * 100) / 100 };
}

/** Chi tiêu theo nhóm quảng cáo của một chiến dịch trong khoảng ngày */
export function adsetBreakdown(campaignId: string, from: string, to: string) {
  return all<any>(`SELECT adset_id, MAX(adset_name) AS name, SUM(spend) AS spend, SUM(results) AS results
    FROM adset_daily WHERE campaign_id = ? AND date BETWEEN ? AND ?
    GROUP BY adset_id HAVING spend > 0 ORDER BY spend DESC`, campaignId, from, to);
}

export const DEFAULT_TRANSFER = '{so_hd} {shop}';
const strip = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

/** Nội dung chuyển khoản: ưu tiên nội dung riêng của hoá đơn, nếu trống thì dùng mẫu trong Cài đặt */
export function transferContent(v: any, d: any, totalText = '') {
  const fmt = (s: string) => { const [y, m, dd] = s.split('-'); return `${dd}/${m}/${y}`; };
  const tpl = (d.transfer_content || '').trim() || getSetting('transfer_template') || DEFAULT_TRANSFER;
  let out = tpl
    .replace(/\{so_hd\}/g, v.number)
    .replace(/\{shop\}/g, d.client?.name || '')
    .replace(/\{tu_ngay\}/g, fmt(v.date_from))
    .replace(/\{den_ngay\}/g, fmt(v.date_to))
    .replace(/\{thang\}/g, v.date_to.slice(5, 7) + '/' + v.date_to.slice(0, 4))
    .replace(/\{tong\}/g, totalText)
    .replace(/\s+/g, ' ').trim();
  if (getSetting('transfer_no_accent') !== '0') out = strip(out);
  return out;
}
