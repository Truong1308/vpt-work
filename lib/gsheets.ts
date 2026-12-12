import crypto from 'node:crypto';
import { all, getSetting, one, setSetting } from './db';
import { decrypt } from './crypto';
import { addDays, ymd } from './format';
import { shopDaily } from './sheet';
import { adItems, serviceLines, totals } from './invoices';

/* ---------- Xác thực bằng tài khoản dịch vụ (service account) ---------- */

export function serviceAccount(): { client_email: string; private_key: string; token_uri: string } | null {
  const enc = getSetting('gsa_key');
  if (!enc) return null;
  return JSON.parse(decrypt(enc));
}

export function parseServiceAccount(json: string) {
  const k = JSON.parse(json);
  if (k.type !== 'service_account' || !k.client_email || !k.private_key) throw new Error('File JSON không phải khoá tài khoản dịch vụ (service account).');
  return k;
}

const g = globalThis as any;
async function accessToken(): Promise<string> {
  const sa = serviceAccount();
  if (!sa) throw new Error('Chưa cài khoá Google trong Cài đặt.');
  if (g.__gtok && g.__gtok.exp > Date.now() + 60_000 && g.__gtok.email === sa.client_email) return g.__gtok.token;
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const aud = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud, iat: now, exp: now + 3600 })}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(unsigned), sa.private_key).toString('base64url');
  const r = await fetch(aud, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Google từ chối khoá: ' + (j.error_description || j.error || r.statusText));
  g.__gtok = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: sa.client_email };
  return j.access_token;
}

async function api(path: string, init: { method?: string; body?: any } = {}) {
  const token = await accessToken();
  const r = await fetch((process.env.GSHEETS_BASE || 'https://sheets.googleapis.com/v4/spreadsheets/') + path, {
    method: init.method || 'GET',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j.error?.message || r.statusText;
    if (r.status === 403 || r.status === 404) throw new Error(`Không mở được Google Sheet (${msg}). Kiểm tra link và đã chia sẻ sheet cho ${serviceAccount()?.client_email} quyền Người chỉnh sửa chưa.`);
    throw new Error('Google Sheets lỗi: ' + msg);
  }
  return j;
}

export function sheetIdFromUrl(url: string): string | null {
  const m = String(url || '').match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return m ? m[1] : /^[a-zA-Z0-9-_]{30,}$/.test(url || '') ? url : null;
}

/* ---------- Dựng bảng theo mẫu ---------- */

const serial = (s: string) => (Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000;
const fromSerial = (n: number) => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000).toISOString().slice(0, 10);
const rgb = (hex: string) => ({ red: parseInt(hex.slice(0, 2), 16) / 255, green: parseInt(hex.slice(2, 4), 16) / 255, blue: parseInt(hex.slice(4, 6), 16) / 255 });
const STATUS = ['Đã thanh toán', 'Chưa thanh toán', 'Đang chạy', 'Tạm dừng'];

/** Đẩy bảng chi tiết của một shop lên Google Sheets: mỗi năm một trang tính "<SHOP> - <năm>" */
export async function pushShop(shopId: number): Promise<string> {
  const shop = one<any>('SELECT * FROM clients WHERE id = ?', shopId);
  if (!shop) throw new Error('Không tìm thấy shop');
  const ssId = sheetIdFromUrl(shop.sheet_url);
  if (!ssId) throw new Error('Shop chưa có link Google Sheet.');
  const local = shopDaily(shopId);

  const meta = await api(`${ssId}?fields=sheets.properties`);
  const years = Array.from(new Set(local.map((r) => r.date.slice(0, 4))));
  let total = 0;
  for (const year of years) {
    const title = `${String(shop.name).toUpperCase()} - ${year}`.slice(0, 95);
    let sheet = meta.sheets?.find((s: any) => s.properties.title === title);
    let sheetId: number;
    if (!sheet) {
      const r = await api(`${ssId}:batchUpdate`, { method: 'POST', body: { requests: [{ addSheet: { properties: { title, gridProperties: { rowCount: 420, columnCount: 9, frozenRowCount: 2 } } } }] } });
      sheetId = r.replies[0].addSheet.properties.sheetId;
      meta.sheets = [...(meta.sheets || []), { properties: { title, sheetId } }];
    } else sheetId = sheet.properties.sheetId;

    // Đọc bảng đang có để giữ ngày cũ và cột Tình trạng bạn đã chọn
    const q = `'${title.replace(/'/g, "''")}'!A3:G400`;
    const cur = await api(`${ssId}/values/${encodeURIComponent(q)}?valueRenderOption=UNFORMATTED_VALUE`);
    const existing = new Map<string, any[]>();
    for (const row of cur.values || []) {
      if (typeof row[0] === 'number') existing.set(fromSerial(row[0]), row);
      else if (row[0] !== undefined && row[0] !== '' && row[0] !== 'Tổng')
        throw new Error(`Trang "${title}" đã có dữ liệu nhập tay (ô "${row[0]}"). Để không ghi đè, hãy đổi tên trang đó hoặc dùng một Google Sheet trống.`);
    }

    const mine = new Map(local.filter((r) => r.date.startsWith(year)).map((r) => [r.date, r]));
    const dates = [...existing.keys(), ...mine.keys()].filter((d) => d.startsWith(year)).sort();
    if (!dates.length) continue;
    const rows: any[][] = [];
    for (let d = dates[0]; d <= dates[dates.length - 1]; d = addDays(d, 1)) {
      const old = existing.get(d);
      const m = mine.get(d);
      // Ngày thuộc hoá đơn: Tình trạng theo hoá đơn. Ngày khác: giữ ô bạn tự chọn trên Sheet
      const status = m?.status ?? old?.[6] ?? '';
      if (m && !m.local && old) rows.push([serial(d), old[1] ?? 0, old[2] ?? 0, old[3] ?? 0, old[4] ?? 0, m.spend || old[5] || 0, status]);
      else if (m) rows.push([serial(d), m.camps, m.reach, m.impressions, m.messages, m.spend, status]);
      else if (old) rows.push([serial(d), old[1] ?? 0, old[2] ?? 0, old[3] ?? 0, old[4] ?? 0, old[5] ?? 0, status]);
      else rows.push([serial(d), 0, 0, 0, 0, 0, status]);
    }
    await writeTable(ssId, sheetId, title, rows);
    total += rows.length;
  }
  const nInv = await pushInvoices(ssId, shop, meta);
  const msg = `Đã đẩy ${total} ngày và ${nInv} hoá đơn lên Google Sheets`;
  setSetting(`sheet_status_${shopId}`, JSON.stringify({ at: Date.now(), ok: true, msg }));
  return msg;
}

async function writeTable(ssId: string, sheetId: number, title: string, rows: any[][]) {
  const first = 3, last = first + rows.length - 1, totalRow = last + 1;
  const weeks: [number, number][] = [];
  let start = 0;
  rows.forEach((r, i) => {
    const sunday = new Date(Date.UTC(1899, 11, 30) + r[0] * 86400000).getUTCDay() === 0;
    if (sunday || i === rows.length - 1) { weeks.push([first + start, first + i]); start = i + 1; }
  });
  const range = (r1: number, r2: number, c1: number, c2: number) => ({ sheetId, startRowIndex: r1 - 1, endRowIndex: r2, startColumnIndex: c1, endColumnIndex: c2 });
  const solid = { style: 'SOLID', color: rgb('000000') };
  const light = { style: 'SOLID', color: rgb('BFBFBF') };

  // 1. Xoá định dạng và ô gộp cũ, ghi giá trị
  await api(`${ssId}:batchUpdate`, { method: 'POST', body: { requests: [
    { unmergeCells: { range: { sheetId } } },
    { updateCells: { range: { sheetId }, fields: 'userEnteredValue,userEnteredFormat,dataValidation' } },
  ] } });
  const values: any[][] = [[title], ['Ngày', 'Tổng camp', 'Tiếp cận', 'Hiển thị', 'Mess', 'Số Tiền Chạy', 'Tình trạng', 'Tổng ngân sách']];
  rows.forEach((r) => values.push([...r]));
  const week = new Map(weeks.map(([a, b]) => [a, `=SUM(F${a}:F${b})`]));
  values.forEach((row, i) => { const rn = i + 1; if (week.has(rn)) row[7] = week.get(rn); });
  values.push(['Tổng', '', `=SUM(C${first}:C${last})`, `=SUM(D${first}:D${last})`, `=SUM(E${first}:E${last})`, `=SUM(F${first}:F${last})`, `=F${totalRow}`]);
  await api(`${ssId}/values/${encodeURIComponent(`'${title.replace(/'/g, "''")}'!A1`)}?valueInputOption=USER_ENTERED`, { method: 'PUT', body: { values } });

  // 2. Định dạng theo mẫu
  const req: any[] = [
    { mergeCells: { range: range(1, 1, 0, 8), mergeType: 'MERGE_ALL' } },
    { repeatCell: { range: range(1, 1, 0, 8), cell: { userEnteredFormat: { backgroundColor: rgb('2F8FA6'), horizontalAlignment: 'CENTER', textFormat: { bold: true, fontSize: 12, foregroundColor: rgb('FFFFFF') } } }, fields: 'userEnteredFormat' } },
    { repeatCell: { range: range(2, 2, 0, 8), cell: { userEnteredFormat: { backgroundColor: rgb('E7EEF5'), horizontalAlignment: 'CENTER', verticalAlignment: 'MIDDLE', textFormat: { bold: true } } }, fields: 'userEnteredFormat' } },
    { repeatCell: { range: range(first, last, 0, 1), cell: { userEnteredFormat: { backgroundColor: rgb('D9D9D9'), horizontalAlignment: 'CENTER', numberFormat: { type: 'DATE', pattern: 'd/m' }, textFormat: { bold: true } } }, fields: 'userEnteredFormat' } },
    { repeatCell: { range: range(first, totalRow, 1, 2), cell: { userEnteredFormat: { horizontalAlignment: 'CENTER' } }, fields: 'userEnteredFormat.horizontalAlignment' } },
    { repeatCell: { range: range(first, totalRow, 2, 4), cell: { userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern: '#,##0' } } }, fields: 'userEnteredFormat.numberFormat' } },
    { repeatCell: { range: range(first, totalRow, 4, 5), cell: { userEnteredFormat: { horizontalAlignment: 'CENTER' } }, fields: 'userEnteredFormat.horizontalAlignment' } },
    { repeatCell: { range: range(first, totalRow, 5, 6), cell: { userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern: '#,##0 "₫"' } } }, fields: 'userEnteredFormat.numberFormat' } },
    { setDataValidation: { range: range(first, last, 6, 7), rule: { condition: { type: 'ONE_OF_LIST', values: STATUS.map((v) => ({ userEnteredValue: v })) }, showCustomUi: true, strict: false } } },
    { updateBorders: { range: range(2, last, 0, 7), top: light, bottom: light, left: light, right: light, innerHorizontal: light, innerVertical: light } },
    { repeatCell: { range: range(totalRow, totalRow, 0, 8), cell: { userEnteredFormat: { backgroundColor: rgb('FFF2CC'), textFormat: { bold: true }, numberFormat: { type: 'NUMBER', pattern: '#,##0' } } }, fields: 'userEnteredFormat(backgroundColor,textFormat)' } },
    { repeatCell: { range: range(totalRow, totalRow, 5, 8), cell: { userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern: '#,##0 "₫"' }, horizontalAlignment: 'CENTER' } }, fields: 'userEnteredFormat(numberFormat,horizontalAlignment)' } },
    { mergeCells: { range: range(totalRow, totalRow, 6, 8), mergeType: 'MERGE_ALL' } },
    { updateBorders: { range: range(totalRow, totalRow, 0, 8), top: solid, bottom: solid } },
    { updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: 2 } }, fields: 'gridProperties.frozenRowCount' } },
    ...[70, 90, 90, 90, 70, 130, 140, 170].map((px, i) => ({ updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: i, endIndex: i + 1 }, properties: { pixelSize: px }, fields: 'pixelSize' } })),
  ];
  for (const [a, b] of weeks) {
    if (b > a) req.push({ mergeCells: { range: range(a, b, 7, 8), mergeType: 'MERGE_ALL' } });
    req.push({ repeatCell: { range: range(a, b, 7, 8), cell: { userEnteredFormat: { backgroundColor: rgb('00FF00'), horizontalAlignment: 'CENTER', verticalAlignment: 'MIDDLE', numberFormat: { type: 'NUMBER', pattern: '#,##0 "₫"' }, textFormat: { bold: true, fontSize: 13 } } }, fields: 'userEnteredFormat' } });
    req.push({ updateBorders: { range: range(a, b, 0, 8), bottom: solid, top: solid } });
    req.push({ updateBorders: { range: range(a, b, 7, 8), left: solid, right: solid } });
  }
  await api(`${ssId}:batchUpdate`, { method: 'POST', body: { requests: req } });
}

/* ---------- Trang "HOÁ ĐƠN": mỗi hoá đơn một khối, mới nhất ở trên ---------- */

const vnDate = (s: string) => `${+s.slice(8, 10)}/${+s.slice(5, 7)}/${s.slice(0, 4)}`;
const PERIOD: Record<string, string> = { week: 'Tuần', month: 'Tháng', custom: 'Tự chọn' };

async function pushInvoices(ssId: string, shop: any, meta: any): Promise<number> {
  const title = `${String(shop.name).toUpperCase()} - HOÁ ĐƠN`.slice(0, 95);
  const invs = all<any>('SELECT * FROM invoices WHERE client_id = ? ORDER BY date_from DESC, id DESC', shop.id);
  let sheet = meta.sheets?.find((x: any) => x.properties.title === title);
  if (!sheet && !invs.length) return 0;
  let sheetId: number;
  if (!sheet) {
    const r = await api(`${ssId}:batchUpdate`, { method: 'POST', body: { requests: [{ addSheet: { properties: { title, gridProperties: { rowCount: 600, columnCount: 8, frozenRowCount: 2 } } } }] } });
    sheetId = r.replies[0].addSheet.properties.sheetId;
    meta.sheets = [...(meta.sheets || []), { properties: { title, sheetId } }];
  } else {
    sheetId = sheet.properties.sheetId;
    const a1 = await api(`${ssId}/values/${encodeURIComponent(`'${title.replace(/'/g, "''")}'!A1`)}`);
    const v = a1.values?.[0]?.[0];
    if (v && v !== title) throw new Error(`Trang "${title}" đã có dữ liệu khác. Hãy đổi tên trang đó để web tạo trang mới.`);
  }
  const values: any[][] = [[title], ['Số HĐ', 'Kỳ', 'Nội dung', 'Kết quả', 'Số tiền', 'Tổng thanh toán', 'Tình trạng', 'Ngày lập']];
  const heads: number[] = [], camps: number[] = [], subs: number[] = [];
  for (const v of invs) {
    let d: any; try { d = JSON.parse(v.data_json); } catch { continue; }
    const t = totals(d);
    heads.push(values.length + 1);
    values.push([v.number, `${vnDate(v.date_from)} - ${vnDate(v.date_to)}`, `Hoá đơn ${(PERIOD[v.period_type] || v.period_type || '').toLowerCase()}`, '', t.spend, t.total,
      v.status === 'paid' ? 'Đã thanh toán' : 'Chưa thanh toán', vnDate(new Date(v.created_at + 7 * 3600e3).toISOString().slice(0, 10))]);
    for (const it of adItems(d)) {
      camps.push(values.length + 1);
      values.push(['', '', it.name, Number(it.results) || 0, Number(it.spend) || 0, '', '', '']);
      for (const a of it.adsets || []) { subs.push(values.length + 1); values.push(['', '', '    • ' + (a.name || a.adset_id), Number(a.results) || 0, Number(a.spend) || 0, '', '', '']); }
    }
    for (const x of serviceLines(d)) values.push(['', '', 'Dịch vụ: ' + x.name, '', Number(x.amount) || 0, '', '', '']);
    if (t.fee) values.push(['', '', d.fee_type === 'fixed' ? 'Phí dịch vụ' : `Phí dịch vụ ${d.fee_value}%`, '', t.fee, '', '', '']);
    for (const x of d.adjustments || []) values.push(['', '', x.label, '', Number(x.amount) || 0, '', '', '']);
    if (t.vat) values.push(['', '', `VAT ${d.vat_percent}%`, '', t.vat, '', '', '']);
  }
  const last = values.length;
  await api(`${ssId}:batchUpdate`, { method: 'POST', body: { requests: [
    { unmergeCells: { range: { sheetId } } },
    { updateCells: { range: { sheetId }, fields: 'userEnteredValue,userEnteredFormat' } },
  ] } });
  await api(`${ssId}/values/${encodeURIComponent(`'${title.replace(/'/g, "''")}'!A1`)}?valueInputOption=RAW`, { method: 'PUT', body: { values } });
  const range = (r1: number, r2: number, c1: number, c2: number) => ({ sheetId, startRowIndex: r1 - 1, endRowIndex: r2, startColumnIndex: c1, endColumnIndex: c2 });
  const fmt = (r: any, f: any, fields: string) => ({ repeatCell: { range: r, cell: { userEnteredFormat: f }, fields: `userEnteredFormat(${fields})` } });
  const light = { style: 'SOLID', color: rgb('BFBFBF') };
  const req: any[] = [
    { mergeCells: { range: range(1, 1, 0, 8), mergeType: 'MERGE_ALL' } },
    fmt(range(1, 1, 0, 8), { backgroundColor: rgb('2F8FA6'), horizontalAlignment: 'CENTER', textFormat: { bold: true, fontSize: 12, foregroundColor: rgb('FFFFFF') } }, 'backgroundColor,horizontalAlignment,textFormat'),
    fmt(range(2, 2, 0, 8), { backgroundColor: rgb('E7EEF5'), horizontalAlignment: 'CENTER', textFormat: { bold: true } }, 'backgroundColor,horizontalAlignment,textFormat'),
    fmt(range(3, Math.max(3, last), 3, 4), { numberFormat: { type: 'NUMBER', pattern: '#,##0' }, horizontalAlignment: 'CENTER' }, 'numberFormat,horizontalAlignment'),
    fmt(range(3, Math.max(3, last), 4, 6), { numberFormat: { type: 'NUMBER', pattern: '#,##0 "₫"' } }, 'numberFormat'),
    { updateBorders: { range: range(2, Math.max(2, last), 0, 8), top: light, bottom: light, left: light, right: light, innerHorizontal: light, innerVertical: light } },
    { updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: 2 } }, fields: 'gridProperties.frozenRowCount' } },
    ...[120, 170, 320, 80, 120, 140, 130, 100].map((px, i) => ({ updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: i, endIndex: i + 1 }, properties: { pixelSize: px }, fields: 'pixelSize' } })),
  ];
  for (const r of heads) {
    req.push(fmt(range(r, r, 0, 8), { backgroundColor: rgb('FCE4D6'), textFormat: { bold: true } }, 'backgroundColor,textFormat'));
    req.push({ updateBorders: { range: range(r, r, 0, 8), top: { style: 'SOLID_MEDIUM', color: rgb('000000') } } });
  }
  for (const r of heads) {
    const paid = values[r - 1][6] === 'Đã thanh toán';
    req.push(fmt(range(r, r, 6, 7), { backgroundColor: rgb(paid ? '00FF00' : 'FFF2CC'), horizontalAlignment: 'CENTER', textFormat: { bold: true } }, 'backgroundColor,horizontalAlignment,textFormat'));
  }
  for (const r of camps) req.push(fmt(range(r, r, 2, 5), { textFormat: { bold: true } }, 'textFormat'));
  for (const r of subs) req.push(fmt(range(r, r, 2, 5), { textFormat: { foregroundColor: rgb('595959') } }, 'textFormat'));
  await api(`${ssId}:batchUpdate`, { method: 'POST', body: { requests: req } });
  return invs.length;
}

/** Tự đẩy shop của một hoá đơn (sau khi tạo / sửa / xoá). Không làm hỏng thao tác chính nếu lỗi. */
export async function pushShopQuiet(shopId: number): Promise<string> {
  if (!getSetting('gsa_key')) return '';
  const shop = one<any>('SELECT sheet_url FROM clients WHERE id = ?', shopId);
  if (!shop?.sheet_url) return '';
  try { await pushShop(shopId); return ' Đã cập nhật Google Sheets.'; } catch (e: any) {
    const msg = String(e?.message || e).slice(0, 300);
    setSetting(`sheet_status_${shopId}`, JSON.stringify({ at: Date.now(), ok: false, msg }));
    return ' (Chưa đẩy được lên Google Sheets: ' + msg + ')';
  }
}

/** Sau mỗi lần đồng bộ: đẩy mọi shop có link Sheet */
export async function pushAllShops() {
  if (!getSetting('gsa_key')) return;
  for (const s of all<any>("SELECT id FROM clients WHERE sheet_url IS NOT NULL AND sheet_url != ''")) {
    try { await pushShop(s.id); } catch (e: any) {
      setSetting(`sheet_status_${s.id}`, JSON.stringify({ at: Date.now(), ok: false, msg: String(e?.message || e).slice(0, 300) }));
    }
  }
}
