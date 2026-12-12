import Link from 'next/link';
import SpendChart from '@/components/SpendChart';
import Flash from '@/components/Flash';
import SubmitButton from '@/components/SubmitButton';
import SyncForm from '@/components/SyncForm';
import { accountStats, dailySeries } from '@/lib/stats';
import { currentIssues } from '@/lib/alerts';
import { all, getSetting } from '@/lib/db';
import { money, monthStart, num, short, ymd } from '@/lib/format';
import { demoData } from '@/app/actions/app';

const COLORS = ['#b8634a', '#e2b48f', '#5f8f6a', '#8a6a58', '#d98c6a', '#9fb5a0', '#c9a27e', '#b3a69a'];

export default async function Overview({ searchParams }: { searchParams: Promise<any> }) {
  const sp = await searchParams;
  const accs = accountStats();
  if (!accs.length) {
    return (
      <>
        <Flash sp={sp} />
        <div className="card" style={{ maxWidth: 640 }}>
          <h1>Chào mừng</h1>
          <p className="sub">Chưa có dữ liệu. Vào <Link href="/settings">Cài đặt</Link> để dán token Meta và đồng bộ, hoặc nạp dữ liệu mẫu để xem thử.</p>
          <div className="filters" style={{ marginTop: 16 }}>
            {getSetting('meta_token') && <SyncForm back="/fb-ads" primary />}
            <form action={demoData}><input type="hidden" name="op" value="load" /><SubmitButton className="btn">Nạp dữ liệu mẫu</SubmitButton></form>
          </div>
        </div>
      </>
    );
  }
  const cur = accs[0].currency || 'VND';
  const month = accs.reduce((s, a) => s + a.spend_month, 0);
  const today = accs.reduce((s, a) => s + a.spend_today, 0);
  const value = accs.reduce((s, a) => s + a.value_month, 0);
  const resToday = accs.reduce((s, a) => s + a.results_today, 0);
  const bad = accs.filter((a) => ![1, 201].includes(a.status)).length;
  const issues = currentIssues();
  const { dates, rows } = dailySeries(30);
  const top = accs.slice(0, 7);
  const series = top.map((a, k) => ({ name: a.name, color: COLORS[k], values: dates.map((d) => rows.find((r) => r.account_id === a.id && r.date === d)?.spend || 0) }));
  if (accs.length > 7) series.push({ name: 'Khác', color: COLORS[7], values: dates.map((d) => rows.filter((r) => r.date === d && !top.some((a) => a.id === r.account_id)).reduce((s, r) => s + r.spend, 0)) });
  const shops = all<any>(`SELECT cl.id, cl.name, COALESCE(SUM(i.spend),0) spend FROM clients cl JOIN campaigns c ON c.client_id = cl.id
    LEFT JOIN insights_daily i ON i.campaign_id = c.id AND i.date >= ? GROUP BY cl.id ORDER BY spend DESC LIMIT 6`, monthStart(ymd()));

  return (
    <>
      <Flash sp={sp} />
      <div className="top"><div>
        <h1>Tháng này đã chi {short(month)}{value > 0 ? `, ROAS ${num(value / month, 2)}` : ''}</h1>
        <p className="sub">{accs.length} tài khoản đang theo dõi. {getSetting('demo') ? 'Đây là dữ liệu mẫu. Bấm Đồng bộ ngay để thay bằng dữ liệu thật.' : 'Số liệu từ Meta Marketing API.'}</p>
      </div>{getSetting('meta_token') && <SyncForm back="/fb-ads" primary />}</div>
      <div className="kpis">
        <div className={'kpi' + (bad ? ' hot' : '')}><span>Tài khoản có vấn đề</span><b>{bad} / {accs.length}</b><i>{bad ? 'Xem mục Cần xử lý' : 'Tất cả hoạt động'}</i></div>
        <div className="kpi"><span>Chi tiêu tháng này</span><b>{short(month)}</b><i>{money(month, cur)}</i></div>
        <div className="kpi"><span>Chi tiêu hôm nay</span><b>{short(today)}</b><i>{resToday} kết quả</i></div>
        <div className="kpi"><span>CPA hôm nay</span><b>{resToday ? short(today / resToday) : '–'}</b><i>chi / kết quả</i></div>
        <div className="kpi"><span>ROAS tháng</span><b>{value > 0 ? num(value / month, 2) : '–'}</b><i className="up">{value > 0 ? 'Doanh thu ' + short(value) : 'Chưa có dữ liệu mua hàng'}</i></div>
      </div>
      <div className="grid2">
        <div className="card"><h2>Chi tiêu 30 ngày theo tài khoản</h2><SpendChart dates={dates} series={series} /></div>
        <div className="card"><h2>Cần xử lý ({issues.length})</h2>
          <ul className="alerts">
            {issues.length ? issues.slice(0, 12).map((i) => <li key={i.rule + i.object_id}><b>{i.title}</b><small>{i.detail}</small></li>)
              : <li className="ok"><b>Không có gì cần xử lý</b><small>Mọi tài khoản đều trong ngưỡng.</small></li>}
          </ul>
          {issues.length > 12 && <p className="note">Và {issues.length - 12} mục khác.</p>}
        </div>
      </div>
      {shops.length > 0 && (
        <div className="card" style={{ marginTop: 20 }}><h2>Chi tiêu tháng này theo shop</h2>
          <table><tbody>{shops.map((s) => <tr key={s.id}><td><Link href={`/fb-ads/clients/${s.id}`}>{s.name}</Link></td><td className="n">{money(s.spend, cur)}</td></tr>)}</tbody></table>
        </div>
      )}
    </>
  );
}
