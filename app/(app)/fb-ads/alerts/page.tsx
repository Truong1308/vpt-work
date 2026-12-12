import Flash from '@/components/Flash';
import SubmitButton from '@/components/SubmitButton';
import { RULE_LABEL, rules } from '@/lib/alerts';
import { all, getSetting } from '@/lib/db';
import { dt } from '@/lib/format';
import { saveRules } from '@/app/actions/app';

export default async function Alerts({ searchParams }: { searchParams: Promise<any> }) {
  const sp = await searchParams;
  const rs = rules();
  const hist = all<any>('SELECT * FROM alerts ORDER BY created_at DESC LIMIT 50');
  const tg = !!getSetting('telegram_chat_id');
  return (
    <>
      <Flash sp={sp} />
      <div className="top"><div>
        <h1>Quy tắc cảnh báo</h1>
        <p className="sub">Kiểm tra sau mỗi lần đồng bộ. Mỗi vấn đề chỉ báo 1 lần mỗi ngày{tg ? ', gửi qua Telegram.' : '. Vào Cài đặt để nhận cảnh báo qua Telegram.'}</p>
      </div></div>
      <div className="grid2e">
        <form className="card" action={saveRules}>
          <h2>Quy tắc</h2>
          {Object.entries(RULE_LABEL).map(([k, v]) => {
            const r = rs.find((x) => x.key === k);
            return (
              <div className="rule" key={k}>
                <input className="chk" type="checkbox" name={'e_' + k} id={'e_' + k} defaultChecked={!!r?.enabled} />
                <label htmlFor={'e_' + k} style={{ color: 'var(--ink)', fontSize: 14 }}>{v.label}</label>
                {v.unit !== undefined ? <span className="filters"><input type="number" step="any" min="0" name={'t_' + k} aria-label={'Ngưỡng ' + v.label} defaultValue={r?.threshold ?? ''} /><span className="muted">{v.unit}</span></span> : <span />}
              </div>
            );
          })}
          <div style={{ marginTop: 12 }}><SubmitButton>Lưu quy tắc</SubmitButton></div>
        </form>
        <div className="card scroll"><h2>Lịch sử cảnh báo</h2>
          <table><tbody>
            {hist.map((h) => <tr key={h.id}><td className="muted" style={{ whiteSpace: 'nowrap' }}>{dt(h.created_at)}</td><td>{h.message}</td></tr>)}
            {!hist.length && <tr><td>Chưa có cảnh báo nào.</td></tr>}
          </tbody></table>
        </div>
      </div>
    </>
  );
}
