import Link from 'next/link';
import Flash from '@/components/Flash';
import CheckAll from '@/components/CheckAll';
import SubmitButton from '@/components/SubmitButton';
import { all } from '@/lib/db';
import { dmy, money } from '@/lib/format';
import { campaignsForInvoice, presetRange } from '@/lib/invoices';
import { makeInvoice } from '@/app/actions/app';

const PRESETS: [string, string][] = [['last_week', 'Tuần trước'], ['this_week', 'Tuần này'], ['last_month', 'Tháng trước'], ['this_month', 'Tháng này'], ['custom', 'Tự chọn ngày']];

export default async function Invoices({ searchParams }: { searchParams: Promise<any> }) {
  const sp = await searchParams;
  const shops = all<any>('SELECT id, name FROM clients ORDER BY name');
  const shop = sp.shop ? Number(sp.shop) : 0;
  const preset = sp.preset || 'last_week';
  let [from, to] = presetRange(preset);
  if (preset === 'custom' && sp.from && sp.to) { from = sp.from; to = sp.to; }
  const camps = shop ? campaignsForInvoice(shop, from, to) : [];
  const period = preset.includes('month') ? 'month' : preset.includes('week') ? 'week' : 'custom';
  const where = sp.shopf ? 'WHERE v.client_id = ' + Number(sp.shopf) : '';
  const list = all<any>(`SELECT v.*, c.name shop FROM invoices v JOIN clients c ON c.id = v.client_id ${where} ORDER BY v.created_at DESC LIMIT 200`);
  const unpaid = list.filter((v) => v.status === 'unpaid').reduce((s, v) => s + v.total, 0);
  return (
    <>
      <Flash sp={sp} />
      <div className="top"><div>
        <h1>Hoá đơn</h1>
        <p className="sub">Lập hoá đơn chi tiết theo tuần hoặc tháng cho từng shop, chọn tất cả hoặc một số chiến dịch. Số liệu được chụp lại lúc lập nên không đổi về sau. Lưu ý: chỉ có dữ liệu chi tiêu của 90 ngày gần nhất.</p>
      </div></div>
      <div className="grid2">
        <div className="card">
          <h2>Lập hoá đơn mới</h2>
          <form method="get" className="row">
            <div className="field"><label htmlFor="shop">Shop</label><select id="shop" name="shop" defaultValue={shop || ''} required><option value="">Chọn shop</option>{shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div className="field"><label htmlFor="preset">Kỳ</label><select id="preset" name="preset" defaultValue={preset}>{PRESETS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="field"><label htmlFor="from">Từ ngày (nếu tự chọn)</label><input id="from" type="date" name="from" defaultValue={from} /></div>
            <div className="field"><label htmlFor="to">Đến ngày</label><input id="to" type="date" name="to" defaultValue={to} /></div>
            <div className="field" style={{ flex: '0 0 auto' }}><button className="btn" type="submit">Xem chiến dịch</button></div>
          </form>
          {!shops.length && <p className="note">Chưa có shop. <Link href="/fb-ads/clients">Thêm shop</Link> trước.</p>}
          {shop > 0 && (
            <form action={makeInvoice} style={{ marginTop: 8 }}>
              <input type="hidden" name="client" value={shop} /><input type="hidden" name="period" value={period} />
              <input type="hidden" name="from" value={from} /><input type="hidden" name="to" value={to} />
              <p className="sub" style={{ marginBottom: 10 }}>Kỳ {dmy(from)} đến {dmy(to)}. Đánh dấu các chiến dịch đưa vào hoá đơn:</p>
              <div className="scroll"><table>
                <thead><tr><th></th><th>Chiến dịch</th><th className="n">Kết quả</th><th className="n">Chi tiêu</th></tr></thead>
                <tbody>
                  {camps.map((c) => (
                    <tr key={c.id}>
                      <td><input className="chk" type="checkbox" name="campaign" value={c.id} defaultChecked={c.spend > 0} aria-label={c.name} /></td>
                      <td>{c.name}<br /><span className="muted">{c.account_name}</span></td>
                      <td className="n">{c.results || '–'}</td>
                      <td className="n">{money(c.spend, c.currency)}</td>
                    </tr>
                  ))}
                  {!camps.length && <tr><td colSpan={4}>Shop này chưa có chiến dịch. Vào trang Shop để gán chiến dịch.</td></tr>}
                </tbody>
                {camps.length > 0 && <tfoot><tr><td></td><td>Tổng nếu chọn tất cả</td><td></td><td className="n">{money(camps.reduce((s, c) => s + c.spend, 0), camps[0].currency)}</td></tr></tfoot>}
              </table></div>
              {camps.length > 0 && (
                <>
                  <div className="field" style={{ marginTop: 12 }}><label htmlFor="note">Ghi chú riêng cho hoá đơn này (không bắt buộc)</label><textarea id="note" name="note" /></div>
                  <div className="filters"><CheckAll name="campaign" /><SubmitButton>Lập hoá đơn</SubmitButton></div>
                </>
              )}
            </form>
          )}
        </div>
        <div className="card scroll">
          <h2>Đã lập {unpaid > 0 && <span className="tag warn" style={{ marginLeft: 6 }}>Chưa thu {money(unpaid)}</span>}</h2>
          <table>
            <tbody>
              {list.map((v) => (
                <tr key={v.id}>
                  <td><Link href={`/fb-ads/invoices/${v.id}`}><b>{v.number}</b></Link><br /><span className="muted">{v.shop} · {dmy(v.date_from)}–{dmy(v.date_to)}</span></td>
                  <td className="n">{money(v.total, v.currency)}<br /><span className={'tag ' + (v.status === 'paid' ? '' : 'warn')}>{v.status === 'paid' ? 'Đã thanh toán' : 'Chưa thanh toán'}</span></td>
                </tr>
              ))}
              {!list.length && <tr><td>Chưa có hoá đơn nào.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
