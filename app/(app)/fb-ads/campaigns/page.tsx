import Link from 'next/link';
import Flash from '@/components/Flash';
import { campaignStats } from '@/lib/stats';
import { all } from '@/lib/db';
import { CAMPAIGN_STATUS, money, num } from '@/lib/format';
import { rules } from '@/lib/alerts';

export default async function Campaigns({ searchParams }: { searchParams: Promise<any> }) {
  const sp = await searchParams;
  const f = { account: sp.account || '', status: sp.status || '', q: sp.q || '', shop: sp.shop || '' };
  let rows = campaignStats(f);
  const shopOf = new Map(all<any>('SELECT c.id, cl.name, cl.id AS sid FROM campaigns c JOIN clients cl ON cl.id = c.client_id').map((r) => [r.id, r]));
  if (f.shop === 'none') rows = rows.filter((r) => !shopOf.has(r.id));
  else if (f.shop) rows = rows.filter((r) => String(shopOf.get(r.id)?.sid) === f.shop);
  const accs = all<any>('SELECT id, name FROM ad_accounts WHERE tracked = 1 ORDER BY name');
  const shops = all<any>('SELECT id, name FROM clients ORDER BY name');
  const cpaTh = rules().find((r) => r.key === 'cpa');
  const sum = rows.reduce((s, r) => s + r.spend_today, 0), res = rows.reduce((s, r) => s + r.results_today, 0);
  return (
    <>
      <Flash sp={sp} />
      <div className="top"><div>
        <h1>Chiến dịch</h1>
        <p className="sub">Số màu đỏ là vượt ngưỡng trong Quy tắc cảnh báo. Gán chiến dịch vào shop ở trang Shop.</p>
      </div>
        <form className="filters" method="get">
          <input name="q" defaultValue={f.q} placeholder="Tìm tên chiến dịch" aria-label="Tìm" />
          <select name="account" defaultValue={f.account} aria-label="Tài khoản"><option value="">Mọi tài khoản</option>{accs.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <select name="shop" defaultValue={f.shop} aria-label="Shop"><option value="">Mọi shop</option><option value="none">Chưa gán shop</option>{shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <select name="status" defaultValue={f.status} aria-label="Trạng thái"><option value="">Mọi trạng thái</option><option value="active">Đang chạy</option><option value="paused">Tạm dừng</option><option value="issues">Có lỗi / bị từ chối</option></select>
          <button className="btn" type="submit">Lọc</button>
        </form>
      </div>
      <div className="card scroll">
        <table>
          <thead><tr><th>Chiến dịch</th><th>Shop</th><th>Trạng thái</th><th className="n">Ngân sách/ngày</th><th className="n">Chi hôm nay</th><th className="n">Kết quả</th><th className="n">CPA</th><th className="n">Chi 7 ngày</th><th className="n">ROAS 7 ngày</th></tr></thead>
          <tbody>
            {rows.map((c) => {
              const cpa = c.results_today ? c.spend_today / c.results_today : 0;
              const hot = cpaTh?.enabled && cpa > Number(cpaTh.threshold);
              const roas = c.spend_7d && c.value_7d ? c.value_7d / c.spend_7d : 0;
              const st = c.rejected ? 'Có QC bị từ chối' : CAMPAIGN_STATUS[c.effective_status] || c.effective_status;
              const sh = shopOf.get(c.id);
              return (
                <tr key={c.id}>
                  <td><b>{c.name}</b><br /><span className="muted">{c.account_name}</span></td>
                  <td>{sh ? <Link href={`/fb-ads/clients/${sh.sid}`}>{sh.name}</Link> : <span className="muted">Chưa gán</span>}</td>
                  <td><span className={'tag ' + (c.rejected || ['WITH_ISSUES', 'DISAPPROVED'].includes(c.effective_status) ? 'warn' : c.effective_status === 'ACTIVE' ? '' : 'off')}>{st}</span></td>
                  <td className="n">{c.daily_budget ? money(c.daily_budget, c.currency) : '–'}</td>
                  <td className="n">{money(c.spend_today, c.currency)}</td>
                  <td className="n">{c.results_today || '–'}</td>
                  <td className={'n ' + (hot ? 'down' : '')}>{cpa ? money(cpa, c.currency) : '–'}</td>
                  <td className="n">{money(c.spend_7d, c.currency)}</td>
                  <td className={'n ' + (roas && roas < 2 ? 'down' : '')}>{roas ? num(roas, 2) : '–'}</td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={9}>Không có chiến dịch nào khớp bộ lọc.</td></tr>}
          </tbody>
        </table>
        <p className="note">{rows.length} chiến dịch · chi hôm nay {money(sum)}{res ? ` · CPA trung bình ${money(sum / res)}` : ''}</p>
      </div>
    </>
  );
}
