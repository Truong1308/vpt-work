import Link from 'next/link';
import Flash from '@/components/Flash';
import ShopForm from '@/components/ShopForm';
import { all } from '@/lib/db';
import { money, monthStart, ymd } from '@/lib/format';

export default async function Shops({ searchParams }: { searchParams: Promise<any> }) {
  const sp = await searchParams;
  const shops = all<any>(`SELECT cl.*, (SELECT COUNT(*) FROM campaigns c WHERE c.client_id = cl.id) n,
    (SELECT COALESCE(SUM(i.spend),0) FROM insights_daily i JOIN campaigns c ON c.id = i.campaign_id WHERE c.client_id = cl.id AND i.date >= ?) spend,
    (SELECT COUNT(*) FROM invoices v WHERE v.client_id = cl.id AND v.status = 'unpaid') unpaid
    FROM clients cl ORDER BY cl.name`, monthStart(ymd()));
  const free = all<any>('SELECT COUNT(*) n FROM campaigns c JOIN ad_accounts a ON a.id = c.account_id AND a.tracked = 1 WHERE c.client_id IS NULL')[0].n;
  return (
    <>
      <Flash sp={sp} />
      <div className="top"><div>
        <h1>Shop</h1>
        <p className="sub">Mỗi shop là một danh mục gồm các chiến dịch của shop đó. Hoá đơn được lập theo shop. {free ? <Link href="/fb-ads/campaigns?shop=none">{free} chiến dịch chưa gán shop.</Link> : null}</p>
      </div></div>
      <div className="grid2">
        <div className="card scroll">
          <table>
            <thead><tr><th>Shop</th><th className="n">Chiến dịch</th><th className="n">Chi tháng này</th><th>Hoá đơn chưa trả</th></tr></thead>
            <tbody>
              {shops.map((s) => (
                <tr key={s.id}>
                  <td><Link href={`/fb-ads/clients/${s.id}`}><b>{s.name}</b></Link><br /><span className="muted">{s.contact}</span></td>
                  <td className="n">{s.n}</td>
                  <td className="n">{money(s.spend)}</td>
                  <td>{s.unpaid ? <Link className="tag warn" href={`/fb-ads/invoices?shopf=${s.id}`}>{s.unpaid} chưa trả</Link> : <span className="muted">–</span>}</td>
                </tr>
              ))}
              {!shops.length && <tr><td colSpan={4}>Chưa có shop nào. Thêm shop ở khung bên cạnh.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card"><h2>Thêm shop</h2><ShopForm /></div>
      </div>
    </>
  );
}
