import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { accountStats } from '@/lib/stats';
import { currentIssues } from '@/lib/alerts';
import { all } from '@/lib/db';
import { money, short, TZ } from '@/lib/format';

export default async function Home() {
  const s = await requireUser();
  const accs = accountStats();
  const today = accs.reduce((a, x) => a + x.spend_today, 0);
  const issues = currentIssues();
  const unpaid = all<any>("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM invoices WHERE status = 'unpaid'")[0];
  const now = new Date();
  const date = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ(), weekday: 'long', day: 'numeric', month: 'numeric' }).format(now);
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), hour: 'numeric', hour12: false }).format(now));
  const hello = h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
  return (
    <>
      <div className="top"><div>
        <p className="sub" style={{ margin: 0, textTransform: 'capitalize' }}>{date}</p>
        <h1>{hello}, {s.username}</h1>
        <p className="sub">Các công việc của bạn trong VPT Work.</p>
      </div></div>
      <div className="hub">
        <Link href="/fb-ads" className="card mod">
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span className="ico"><svg viewBox="0 0 24 24"><path d="M3 11v2l13 6V5zM16 8a4 4 0 0 1 0 8M6 13v5h3" /></svg></span>
            <div><h2>FB Ads Control</h2><span className="muted">Kiểm soát quảng cáo Facebook, shop và hoá đơn</span></div>
          </div>
          <div className="stats">
            <div><b>{accs.length ? short(today) : '–'}</b><span>Chi hôm nay</span></div>
            <div><b className={issues.length ? 'down' : ''}>{issues.length}</b><span>Cần xử lý</span></div>
            <div><b>{unpaid.n}</b><span>Hoá đơn chưa thu</span></div>
          </div>
          {issues[0] ? <div className="hint">⚠ {issues[0].title}</div> : unpaid.n ? <div className="hint">Còn {money(unpaid.t)} chưa thu từ các shop</div> : <div className="hint">Mọi thứ ổn.</div>}
        </Link>
        <div className="card mod ghost"><b style={{ color: 'var(--ink)' }}>Thêm công việc</b><span>Các danh mục công việc khác sẽ được thêm vào đây.</span></div>
      </div>
    </>
  );
}
