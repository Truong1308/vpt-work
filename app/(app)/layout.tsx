import Nav from '@/components/Nav';
import IdleLock from '@/components/IdleLock';
import { requireUser } from '@/lib/auth';
import { getSetting } from '@/lib/db';
import { dt } from '@/lib/format';
import SyncForm from '@/components/SyncForm';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireUser();
  const last = getSetting('last_sync_at');
  const err = getSetting('last_sync_error');
  const demo = getSetting('demo');
  const connected = !!getSetting('meta_token');
  return (
    <div className="app">
      <nav className="side" aria-label="Điều hướng">
        <div className="brand">VPT Work<small>Không gian làm việc của bạn</small></div>
        <Nav />
        <div className="foot">Đăng nhập: {s.username}<br />2FA <b>đang bật</b> · tự khoá sau {process.env.IDLE_LOCK_MINUTES || 10} phút<br />
          <a className="btn sm" href="/logout" style={{ marginTop: 10 }}>Đăng xuất</a></div>
      </nav>
      <main>
        <header className="hdr">
          <div className="me">
            {demo && <span className="tag blue">Đang xem dữ liệu mẫu</span>}
            {!connected && !demo && <span className="tag warn">Chưa kết nối Meta</span>}
            {err ? <span className="err" title={err}>FB Ads đồng bộ lỗi: {err.slice(0, 90)}</span> : <span className="sync">{last ? 'FB Ads: đồng bộ lúc ' + dt(Number(last)) : 'FB Ads: chưa đồng bộ lần nào'}</span>}
          </div>
          <div className="me">
            {connected && (
              <SyncForm back="/fb-ads" />
            )}
            <span className="av" aria-hidden="true">{s.username.slice(0, 1)}</span>
          </div>
        </header>
        {children}
      </main>
      <IdleLock minutes={Number(process.env.IDLE_LOCK_MINUTES || 10)} />
    </div>
  );
}
