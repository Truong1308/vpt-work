import Link from 'next/link';
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import Flash from '@/components/Flash';
import PrintTools from '@/components/PrintTools';
import { one } from '@/lib/db';
import { dmy, money, TZ } from '@/lib/format';
import { deleteInvoice, setInvoiceStatus } from '@/app/actions/app';
import { adItems, serviceLines, totals, transferContent } from '@/lib/invoices';

export default async function Invoice({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<any> }) {
  const { id } = await params;
  const sp = await searchParams;
  const v = one<any>('SELECT * FROM invoices WHERE id = ?', Number(id));
  if (!v) notFound();
  const d = JSON.parse(v.data_json);
  const ads = adItems(d);
  const svcs = serviceLines(d).filter((x: any) => x.amount);
  const t = totals(d);
  const cur = v.currency;
  const transfer = transferContent(v, d, money(t.total, cur).replace(/\s/g, ''));
  const kind = v.period_type === 'week' ? 'tuần' : v.period_type === 'month' ? 'tháng' : 'kỳ';
  const feeLabel = d.fee_type === 'fixed' ? 'Phí dịch vụ' : `Phí dịch vụ (${d.fee_value}%)`;
  const text = [
    `HOÁ ĐƠN ${v.number}`,
    `Shop: ${d.client.name}`,
    `Kỳ ${kind}: ${dmy(v.date_from)} - ${dmy(v.date_to)}`,
    '',
    ...ads.filter((i: any) => i.spend > 0).flatMap((i: any) => [`• ${i.name}: ${money(i.spend, cur)}${i.results ? ` · ${i.results} kết quả` : ''}`, ...(i.adsets || []).map((a: any) => `   - ${a.name}: ${money(a.spend, cur)}${a.results ? ` · ${a.results} kết quả` : ''}`)]),
    '',
    `Tiền quảng cáo: ${money(t.spend, cur)}`,
    ...svcs.map((x: any) => `${x.name}${x.note ? ` (${x.note})` : ''}: ${money(x.amount, cur)}`),
    t.fee ? `${feeLabel}: ${money(t.fee, cur)}` : '',
    ...(d.adjustments || []).map((a: any) => `${a.label}: ${money(a.amount, cur)}`),
    t.vat ? `VAT (${d.vat_percent}%): ${money(t.vat, cur)}` : '',
    `TỔNG THANH TOÁN: ${money(t.total, cur)}`,
    d.seller.bank_account ? `\nChuyển khoản: ${d.seller.bank_name} - ${d.seller.bank_account} - ${d.seller.bank_holder}\nNội dung: ${transfer}` : '',
  ].filter((x) => x !== '').join('\n');
  return (
    <>
      <div className="noprint"><Flash sp={sp} /></div>
      <div className="toolbar">
        <Link className="btn" href="/fb-ads/invoices">‹ Danh sách</Link>
        <Link className="btn" href={`/fb-ads/invoices/${v.id}/edit`}>Sửa hoá đơn</Link>
        <PrintTools text={text} />
        <a className="btn" href={`/fb-ads/export?invoice=${v.id}`}>Tải bảng Excel</a>
        <form action={setInvoiceStatus}><input type="hidden" name="id" value={v.id} /><input type="hidden" name="status" value={v.status === 'paid' ? 'unpaid' : 'paid'} />
          <button className="btn" type="submit">{v.status === 'paid' ? 'Chuyển về chưa thanh toán' : 'Đánh dấu đã thanh toán'}</button></form>
        <form action={deleteInvoice}><input type="hidden" name="id" value={v.id} /><button className="btn danger" type="submit">Xoá</button></form>
      </div>
      <article className="inv">
        <div className="ihead">
          <div><h1>Hoá đơn chi phí quảng cáo</h1><div>Kỳ {kind}: {dmy(v.date_from)} – {dmy(v.date_to)}</div></div>
          <div style={{ textAlign: 'right' }}><b style={{ fontSize: 18 }}>{v.number}</b><br />Ngày lập: {new Intl.DateTimeFormat('vi-VN', { timeZone: TZ(), dateStyle: 'short' }).format(new Date(v.created_at))}<br />
            <span className={'tag ' + (v.status === 'paid' ? '' : 'warn')}>{v.status === 'paid' ? 'Đã thanh toán' : 'Chưa thanh toán'}</span></div>
        </div>
        <div className="parties">
          <div><b>Bên cung cấp</b>{d.seller.name || '—'}{d.seller.phone && <><br />{d.seller.phone}</>}</div>
          <div><b>Gửi đến</b>{d.client.name}{d.client.contact && <><br />{d.client.contact}</>}</div>
        </div>
        <div className="scroll"><table>
          <thead><tr><th>#</th><th>Chiến dịch</th><th>Tài khoản QC</th><th className="n">Kết quả</th><th className="n">Chi tiêu</th></tr></thead>
          <tbody>{ads.map((i: any, k: number) => (
            <Fragment key={i.campaign_id || k}>
              <tr className="camp"><td>{k + 1}</td><td><b>{i.name}</b></td><td>{i.account_name}</td><td className="n">{i.results || '–'}</td><td className="n"><b>{money(i.spend, cur)}</b></td></tr>
              {(i.adsets || []).map((a: any) => (
                <tr className="adset" key={a.adset_id}><td></td><td>↳ {a.name}</td><td className="muted">Nhóm quảng cáo</td><td className="n">{a.results || '–'}</td><td className="n">{money(a.spend, cur)}</td></tr>
              ))}
            </Fragment>
          ))}</tbody>
        </table></div>
        {svcs.length > 0 && (
          <div className="scroll" style={{ marginTop: 18 }}><table>
            <thead><tr><th>#</th><th>Dịch vụ / chi phí khác</th><th>Ghi chú</th><th className="n">Số tiền</th></tr></thead>
            <tbody>{svcs.map((x: any, k: number) => <tr key={k}><td>{k + 1}</td><td><b>{x.name}</b></td><td>{x.note}</td><td className="n"><b>{money(x.amount, cur)}</b></td></tr>)}</tbody>
          </table></div>
        )}
        <div className="tot">
          <div><span>Tiền quảng cáo</span><span>{money(t.spend, cur)}</span></div>
          {t.services !== 0 && <div><span>Dịch vụ / chi phí khác</span><span>{money(t.services, cur)}</span></div>}
          {t.fee > 0 && <div><span>{feeLabel}</span><span>{money(t.fee, cur)}</span></div>}
          {(d.adjustments || []).map((a: any, k: number) => <div key={k}><span>{a.label}</span><span>{money(a.amount, cur)}</span></div>)}
          {t.vat > 0 && <div><span>VAT ({d.vat_percent}%)</span><span>{money(t.vat, cur)}</span></div>}
          <div className="g"><span>Tổng thanh toán</span><span>{money(t.total, cur)}</span></div>
        </div>
        <h2 style={{ marginTop: 26, fontSize: 15 }}>Chi tiêu theo ngày</h2>
        <div className="daily">{d.daily.map((x: any) => <div key={x.date}><span>{dmy(x.date)}</span><span>{money(x.spend, cur)}</span></div>)}</div>
        {(d.seller.bank_account || d.note) && (
          <div className="pay">
            {d.seller.bank_account && <><b>Thông tin chuyển khoản</b><br />Ngân hàng: {d.seller.bank_name}<br />Số tài khoản: <b>{d.seller.bank_account}</b><br />Chủ tài khoản: {d.seller.bank_holder}<br />Nội dung: <b>{transfer}</b></>}
            {d.note && <p style={{ margin: d.seller.bank_account ? '10px 0 0' : 0 }}>{d.note}</p>}
          </div>
        )}
        <p style={{ fontSize: 12, color: '#8a7f76', marginTop: 18 }}>Số liệu chi tiêu lấy từ Meta Ads Manager tại thời điểm lập hoá đơn.</p>
      </article>
    </>
  );
}
