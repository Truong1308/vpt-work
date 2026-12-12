import ExcelJS from 'exceljs';
import { all } from './db';
import { addDays, ymd } from './format';
import { adItems } from './invoices';

export type DayRow = { date: string; camps: number; reach: number; impressions: number; messages: number; spend: number; status?: string; invoice?: string; local?: boolean };

/** Số liệu theo ngày của một nhóm chiến dịch */
export function dailyMetrics(campaignIds: string[], from: string, to: string): DayRow[] {
  const rows = campaignIds.length ? all<any>(`
    SELECT date, SUM(CASE WHEN spend > 0 THEN 1 ELSE 0 END) camps, SUM(reach) reach, SUM(impressions) impressions,
      SUM(messages) messages, SUM(spend) spend
    FROM insights_daily WHERE campaign_id IN (${campaignIds.map(() => '?').join(',')}) AND date BETWEEN ? AND ?
    GROUP BY date`, ...campaignIds, from, to) : [];
  const out: DayRow[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const r = rows.find((x) => x.date === d);
    out.push({ date: d, camps: r?.camps || 0, reach: r?.reach || 0, impressions: r?.impressions || 0, messages: r?.messages || 0, spend: r?.spend || 0 });
  }
  return out;
}

/**
 * Bảng theo ngày của cả shop, có tính hoá đơn:
 * ngày nằm trong hoá đơn thì tiền chạy = số trên hoá đơn (đã sửa) + tiền của chiến dịch không nằm trong hoá đơn đó.
 * Hoá đơn lập sau ghi đè hoá đơn lập trước nếu trùng ngày. Tình trạng lấy theo hoá đơn.
 */
export function shopDaily(shopId: number, from?: string, to?: string): DayRow[] {
  const ids = all<any>('SELECT id FROM campaigns WHERE client_id = ?', shopId).map((x) => x.id as string);
  const invs = all<any>('SELECT * FROM invoices WHERE client_id = ? ORDER BY id', shopId);
  const over = new Map<string, { spend: number; ids: Set<string>; paid: boolean; number: string }>();
  for (const v of invs) {
    let d: any; try { d = JSON.parse(v.data_json); } catch { continue; }
    const set = new Set<string>(adItems(d).map((x: any) => String(x.campaign_id)));
    for (const x of d.daily || []) over.set(x.date, { spend: Number(x.spend) || 0, ids: set, paid: v.status === 'paid', number: v.number });
  }
  const ph = ids.map(() => '?').join(',');
  if (!from) {
    const first = ids.length ? all<any>(`SELECT MIN(date) d FROM insights_daily WHERE spend > 0 AND campaign_id IN (${ph})`, ...ids)[0]?.d : null;
    from = [first, ...over.keys()].filter(Boolean).sort()[0] || ymd();
  }
  if (!to) to = [ymd(), ...over.keys()].sort().pop()!;
  const rows = dailyMetrics(ids, from, to);
  const per = ids.length ? all<any>(`SELECT date, campaign_id, spend FROM insights_daily WHERE campaign_id IN (${ph}) AND date BETWEEN ? AND ? AND spend != 0`, ...ids, from, to) : [];
  const localDays = new Set(per.map((x) => x.date));
  for (const r of rows) {
    r.local = localDays.has(r.date);
    const o = over.get(r.date);
    if (!o) continue;
    const other = per.filter((x) => x.date === r.date && !o.ids.has(String(x.campaign_id))).reduce((s, x) => s + x.spend, 0);
    r.spend = Math.round((o.spend + other) * 100) / 100;
    r.status = o.paid ? 'Đã thanh toán' : 'Chưa thanh toán';
    r.invoice = o.number;
    r.local = true;
  }
  return rows;
}

const STATUS = ['Đã thanh toán', 'Chưa thanh toán', 'Đang chạy', 'Tạm dừng'];
const thin = { style: 'thin' as const, color: { argb: 'FFBFBFBF' } };
const thick = { style: 'medium' as const, color: { argb: 'FF000000' } };

/** Bảng chi tiết theo mẫu: mỗi ngày một dòng, gộp ô tổng ngân sách theo tuần (thứ 2 đến chủ nhật) */
export async function buildSheet(title: string, rows: DayRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'VPT Work';
  const ws = wb.addWorksheet('Chi tiết', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws.columns = [
    { key: 'a', width: 9 }, { key: 'b', width: 12 }, { key: 'c', width: 11 }, { key: 'd', width: 11 },
    { key: 'e', width: 9 }, { key: 'f', width: 16 }, { key: 'g', width: 18 }, { key: 'h', width: 22 },
  ];
  ws.mergeCells('A1:H1');
  const t = ws.getCell('A1');
  t.value = title;
  t.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
  t.alignment = { horizontal: 'center', vertical: 'middle' };
  t.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F8FA6' } };
  ws.getRow(1).height = 22;

  const heads = ['Ngày', 'Tổng camp', 'Tiếp cận', 'Hiển thị', 'Mess', 'Số Tiền Chạy', 'Tình trạng', 'Tổng ngân sách'];
  const hr = ws.getRow(2);
  heads.forEach((h, i) => {
    const c = hr.getCell(i + 1);
    c.value = h;
    c.font = { bold: true, size: i === 7 ? 13 : 11 };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i === 0 ? 'FFD9D9D9' : 'FFE7EEF5' } };
    c.border = { top: thin, left: thin, bottom: thick, right: thin };
  });
  hr.height = 24;

  const first = 3;
  rows.forEach((r, i) => {
    const [y, m, d] = r.date.split('-');
    const row = ws.getRow(first + i);
    row.values = [`${Number(d)}/${Number(m)}`, r.camps, r.reach, r.impressions, r.messages, r.spend, r.status || ''];
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
    row.getCell(1).alignment = { horizontal: 'center' };
    row.getCell(2).alignment = { horizontal: 'center' };
    row.getCell(3).numFmt = '#,##0';
    row.getCell(4).numFmt = '#,##0';
    row.getCell(5).alignment = { horizontal: 'center' };
    row.getCell(6).numFmt = '#,##0 "₫"';
    row.getCell(7).dataValidation = { type: 'list', allowBlank: true, formulae: [`"${STATUS.join(',')}"`] };
    for (let k = 1; k <= 7; k++) row.getCell(k).border = { top: thin, left: thin, bottom: thin, right: thin };
  });

  // Gộp theo tuần: thứ 2 đến chủ nhật
  let start = 0;
  const weekEnd = (s: string) => new Date(s + 'T00:00:00Z').getUTCDay() === 0;
  for (let i = 0; i < rows.length; i++) {
    if (weekEnd(rows[i].date) || i === rows.length - 1) {
      const r1 = first + start, r2 = first + i;
      if (r2 > r1) ws.mergeCells(`H${r1}:H${r2}`);
      const c = ws.getCell(`H${r1}`);
      c.value = { formula: `SUM(F${r1}:F${r2})`, result: rows.slice(start, i + 1).reduce((s, x) => s + x.spend, 0) };
      c.numFmt = '#,##0 "₫"';
      c.font = { bold: true, size: 13 };
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00FF00' } };
      c.border = { top: thick, left: thick, bottom: thick, right: thick };
      // Đường kẻ đậm ngăn giữa các tuần
      for (let k = 1; k <= 7; k++) {
        const cell = ws.getCell(r2, k);
        cell.border = { ...cell.border, bottom: thick };
      }
      start = i + 1;
    }
  }

  // Dòng tổng cộng
  const last = first + rows.length - 1;
  const tr = ws.getRow(last + 1);
  tr.getCell(1).value = 'Tổng';
  const sumCol = (col: string, k: number) => ({ formula: `SUM(${col}${first}:${col}${last})`, result: rows.reduce((s, x: any) => s + x[k], 0) });
  tr.getCell(3).value = sumCol('C', 'reach' as any);
  tr.getCell(4).value = sumCol('D', 'impressions' as any);
  tr.getCell(5).value = sumCol('E', 'messages' as any);
  tr.getCell(6).value = sumCol('F', 'spend' as any);
  ws.mergeCells(`G${last + 1}:H${last + 1}`);
  tr.getCell(7).value = { formula: `F${last + 1}`, result: rows.reduce((s, x) => s + x.spend, 0) };
  [3, 4].forEach((k) => (tr.getCell(k).numFmt = '#,##0'));
  tr.getCell(6).numFmt = '#,##0 "₫"';
  tr.getCell(7).numFmt = '#,##0 "₫"';
  tr.font = { bold: true };
  tr.getCell(7).alignment = { horizontal: 'center' };
  for (let k = 1; k <= 8; k++) {
    tr.getCell(k).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
    tr.getCell(k).border = { top: thick, left: thin, bottom: thick, right: thin };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
