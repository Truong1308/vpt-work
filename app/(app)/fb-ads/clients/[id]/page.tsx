import Link from 'next/link';
import { notFound } from 'next/navigation';
import Flash from '@/components/Flash';
import ShopForm from '@/components/ShopForm';
import CheckAll from '@/components/CheckAll';
import SubmitButton from '@/components/SubmitButton';
import { all, getSetting, one } from '@/lib/db';
import { CAMPAIGN_STATUS, dt, money, monthStart, ymd } from '@/lib/format';
import { deleteClient, pushShopNow, setShopCampaigns } from '@/app/actions/app';

export default async function Shop({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<any> }) {
  const { id } = await params;
  const sp = await searchParams;
  const c = one<any>('SELECT * FROM clients WHERE id = ?', Number(id));
  if (!c) notFound();
  const m = monthStart(ymd());
  const mine = all<any>(`SELECT c.id, c.name, c.effective_status, a.name acc, a.currency, COALESCE(SUM(i.spend),0) spend
    FROM campaigns c JOIN ad_accounts a ON a.id = c.account_id LEFT JOIN insights_daily i ON i.campaign_id = c.id AND i.date >= ?
    WHERE c.client_id = ? GROUP BY c.id ORDER BY spend DESC, c.name`, m, c.id);
  const free = all<any>(`SELECT c.id, c.name, a.name acc FROM campaigns c JOIN ad_accounts a ON a.id = c.account_id AND a.tracked = 1
    WHERE c.client_id IS NULL AND c.effective_status NOT IN ('DELETED','ARCHIVED') ORDER BY a.name, c.name`);
  const total = mine.reduce((s, x) => s + x.spend, 0);
  const hasKey = !!getSetting('gsa_key');
  let st: any = null;
  try { st = JSON.parse(getSetting(`sheet_status_${c.id}`) || 'null'); } catch { st = null; }
  return (
    <>
      <Flash sp={sp} />
      <div className="top"><div>
        <p className="sub" style={{ margin: 0 }}><Link href="/fb-ads/clients">Shop</Link> ›</p>
        <h1>{c.name}</h1>
        <p className="sub">{mine.length} chiến dịch · chi tháng này {money(total)}</p>
      </div>
        <div className="filters">
          <Link className="btn pri" href={`/fb-ads/invoices?shop=${c.id}&preset=last_week`}>Lập hoá đơn tuần trước</Link>
          <Link className="btn pri" href={`/fb-ads/invoices?shop=${c.id}&preset=last_month`}>Lập hoá đơn tháng trước</Link>
        </div>
      </div>
      <form className="card filters" method="get" action="/fb-ads/export" style={{ marginBottom: 20 }}>
        <input type="hidden" name="shop" value={c.id} />
        <b style={{ marginRight: 6 }}>Bảng chi tiết theo ngày (Excel)</b>
        <select name="preset" defaultValue="this_month" aria-label="Kỳ"><option value="this_month">Tháng này</option><option value="last_month">Tháng trước</option><option value="this_week">Tuần này</option><option value="last_week">Tuần trước</option><option value="custom">Tự chọn ngày</option></select>
        <input type="date" name="from" aria-label="Từ ngày" />
        <input type="date" name="to" aria-label="Đến ngày" />
        <button className="btn" type="submit">Tải Excel</button>
      </form>
      <div className="card filters" style={{ marginBottom: 20 }}>
        <b style={{ marginRight: 6 }}>Google Sheets</b>
        {!hasKey ? <span className="muted">Chưa cài khoá Google. Vào <Link href="/settings">Cài đặt</Link> › Google Sheets.</span>
          : !c.sheet_url ? <span className="muted">Dán link Google Sheet vào ô "Link Google Sheet" ở mục Thông tin shop.</span>
          : <>
            <form action={pushShopNow}><input type="hidden" name="id" value={c.id} /><SubmitButton className="btn pri" pending="Đang đẩy…">Đẩy lên Sheets</SubmitButton></form>
            <a className="btn" href={c.sheet_url} target="_blank" rel="noreferrer">Mở Sheet</a>
            {st && <span className={st.ok ? 'muted' : 'tag warn'}>{st.ok ? 'Lần cuối: ' : 'Lỗi: '}{st.ok ? dt(st.at) : st.msg}</span>}
          </>}
      </div>
      <div className="grid2">
        <form className="card scroll" action={setShopCampaigns}>
          <input type="hidden" name="id" value={c.id} />
          <h2>Chiến dịch của shop</h2>
          <table>
            <thead><tr><th>Bỏ</th><th>Chiến dịch</th><th>Trạng thái</th><th className="n">Chi tháng này</th></tr></thead>
            <tbody>
              {mine.map((x) => (
                <tr key={x.id}>
                  <td><input className="chk" type="checkbox" name="remove" value={x.id} aria-label={'Bỏ ' + x.name} /></td>
                  <td><b>{x.name}</b><br /><span className="muted">{x.acc}</span></td>
                  <td><span className={'tag ' + (x.effective_status === 'ACTIVE' ? '' : 'off')}>{CAMPAIGN_STATUS[x.effective_status] || x.effective_status}</span></td>
                  <td className="n">{money(x.spend, x.currency)}</td>
                </tr>
              ))}
              {!mine.length && <tr><td colSpan={4}>Chưa có chiến dịch. Chọn ở danh sách bên dưới hoặc đặt từ khoá tự gán.</td></tr>}
            </tbody>
          </table>
          {free.length > 0 && (
            <>
              <h2 style={{ marginTop: 22 }}>Thêm chiến dịch chưa thuộc shop nào</h2>
              <div style={{ maxHeight: 340, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 8, padding: '6px 10px' }}>
                {free.map((x) => (
                  <label key={x.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '6px 0', color: 'var(--ink)', fontSize: 14 }}>
                    <input className="chk" type="checkbox" name="add" value={x.id} />{x.name} <span className="muted">· {x.acc}</span>
                  </label>
                ))}
              </div>
              <div className="filters" style={{ marginTop: 10 }}><CheckAll name="add" /></div>
            </>
          )}
          <div style={{ marginTop: 14 }}><SubmitButton>Cập nhật chiến dịch</SubmitButton></div>
        </form>
        <div className="card"><h2>Thông tin shop</h2><ShopForm c={c} />
          <form action={deleteClient} style={{ marginTop: 16 }}><input type="hidden" name="id" value={c.id} /><button className="btn danger" type="submit">Xoá shop</button></form>
        </div>
      </div>
    </>
  );
}
