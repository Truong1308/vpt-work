import Flash from '@/components/Flash';
import { accountStats } from '@/lib/stats';
import { ACCOUNT_STATUS, money, num } from '@/lib/format';
import { updateAccount } from '@/app/actions/app';

export default async function Accounts({ searchParams }: { searchParams: Promise<any> }) {
  const sp = await searchParams;
  const accs = accountStats(false);
  const bad = accs.filter((a) => a.tracked && ![1, 201].includes(a.status)).length;
  return (
    <>
      <Flash sp={sp} />
      <div className="top"><div>
        <h1>{accs.length} tài khoản{bad ? `, ${bad} đang có vấn đề` : ''}</h1>
        <p className="sub">Danh sách lấy từ token Meta. Bỏ chọn "Theo dõi" với tài khoản không cần đồng bộ để tiết kiệm thời gian.</p>
      </div></div>
      <div className="card scroll">
        <table>
          <thead><tr><th>Tài khoản</th><th>Trạng thái</th><th className="n">Chi hôm nay</th><th className="n">Chi tháng này</th><th>Giới hạn chi tiêu</th><th className="n">ROAS 7 ngày</th><th>Theo dõi</th></tr></thead>
          <tbody>
            {accs.map((a) => {
              const ok = [1, 201].includes(a.status);
              const pc = a.spend_cap > 0 ? Math.min(100, (a.amount_spent / a.spend_cap) * 100) : 0;
              return (
                <tr key={a.id} style={{ opacity: a.tracked ? 1 : 0.55 }}>
                  <td><b>{a.name}</b><br /><span className="muted">{a.id} · {a.currency}</span></td>
                  <td><span className={'tag ' + (ok ? '' : 'warn')}>{ACCOUNT_STATUS[a.status] || a.status}</span></td>
                  <td className="n">{money(a.spend_today, a.currency)}</td>
                  <td className="n">{money(a.spend_month, a.currency)}</td>
                  <td>{a.spend_cap > 0 ? <>{num(pc, 0)}% của {money(a.spend_cap, a.currency)}<div className="meter"><i className={pc >= 80 ? 'hot' : ''} style={{ width: pc + '%' }} /></div></> : <span className="muted">Không giới hạn</span>}</td>
                  <td className={'n ' + (a.value_7d && a.value_7d / a.spend_7d < 2 ? 'down' : '')}>{a.spend_7d && a.value_7d ? num(a.value_7d / a.spend_7d, 2) : '–'}</td>
                  <td>
                    <form action={updateAccount} className="filters">
                      <input type="hidden" name="id" value={a.id} />
                      <input className="chk" type="checkbox" name="tracked" defaultChecked={!!a.tracked} aria-label={'Theo dõi ' + a.name} />
                      <button className="btn sm" type="submit">Lưu</button>
                    </form>
                  </td>
                </tr>
              );
            })}
            {!accs.length && <tr><td colSpan={7}>Chưa có tài khoản. Vào Cài đặt để kết nối Meta.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
