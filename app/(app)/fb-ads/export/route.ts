import { getSession } from '@/lib/auth';
import { one } from '@/lib/db';
import { adItems, presetRange } from '@/lib/invoices';
import { buildSheet, dailyMetrics, shopDaily } from '@/lib/sheet';

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bang';

export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.stage !== 'full') return new Response('Chưa đăng nhập', { status: 401 });
  const q = new URL(req.url).searchParams;
  let title = '', rows, name = '';

  if (q.get('invoice')) {
    const v = one<any>('SELECT * FROM invoices WHERE id = ?', Number(q.get('invoice')));
    if (!v) return new Response('Không tìm thấy hoá đơn', { status: 404 });
    const d = JSON.parse(v.data_json);
    const ids = adItems(d).map((x: any) => x.campaign_id);
    rows = dailyMetrics(ids, v.date_from, v.date_to);
    // Tiền chạy lấy theo hoá đơn (đã sửa nếu có)
    const spend = new Map((d.daily || []).map((x: any) => [x.date, Number(x.spend) || 0]));
    rows.forEach((r) => { if (spend.has(r.date)) r.spend = spend.get(r.date) as number; r.status = v.status === 'paid' ? 'Đã thanh toán' : 'Chưa thanh toán'; });
    title = `${String(d.client?.name || '').toUpperCase()} - ${v.date_to.slice(0, 4)}`;
    name = `${v.number}-${slug(d.client?.name || '')}`;
  } else {
    const shop = one<any>('SELECT * FROM clients WHERE id = ?', Number(q.get('shop')));
    if (!shop) return new Response('Không tìm thấy shop', { status: 404 });
    let [from, to] = presetRange(q.get('preset') || 'this_month');
    if (q.get('preset') === 'custom' && q.get('from') && q.get('to')) { from = q.get('from')!; to = q.get('to')!; }
    if (from > to) return new Response('Khoảng ngày không hợp lệ', { status: 400 });
    rows = shopDaily(shop.id, from, to);
    title = `${String(shop.name).toUpperCase()} - ${to.slice(0, 4)}`;
    name = `${slug(shop.name)}-${from}-${to}`;
  }
  const buf = await buildSheet(title, rows);
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
