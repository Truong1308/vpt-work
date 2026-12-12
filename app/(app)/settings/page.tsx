import Flash from '@/components/Flash';
import SubmitButton from '@/components/SubmitButton';
import SyncForm from '@/components/SyncForm';
import { all, getSetting } from '@/lib/db';
import { DEFAULT_TRANSFER } from '@/lib/invoices';
import { dt } from '@/lib/format';
import { serviceAccount } from '@/lib/gsheets';
import { changePassword, demoData, removeGoogleKey, removeMetaToken, saveGoogleKey, saveBusiness, saveMetaToken, saveTelegram, testTelegram } from '@/app/actions/app';

export default async function Settings({ searchParams }: { searchParams: Promise<any> }) {
  const sp = await searchParams;
  const hasToken = !!getSetting('meta_token');
  const hasTg = !!getSetting('telegram_token');
  const logs = all<any>('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 30');
  const g = (k: string) => getSetting(k) || '';
  let gsa: string | null = null;
  try { gsa = serviceAccount()?.client_email || null; } catch { gsa = null; }
  return (
    <>
      <Flash sp={sp} />
      <div className="top"><div><h1>Cài đặt</h1><p className="sub">Token được mã hoá AES-256-GCM trước khi lưu. Website chỉ cần quyền đọc (ads_read).</p></div></div>
      <div className="grid2e">
        <div className="card">
          <h2>Kết nối Meta {hasToken ? <span className="tag">Đã kết nối</span> : <span className="tag warn">Chưa kết nối</span>}</h2>
          <form action={saveMetaToken}>
            <div className="field"><label htmlFor="token">Token System User (quyền ads_read)</label><input id="token" name="token" type="password" autoComplete="off" placeholder={hasToken ? 'Đã lưu. Dán token mới để thay.' : 'Dán token vào đây'} required /></div>
            <div className="filters"><SubmitButton pending="Đang kiểm tra…">Kiểm tra và lưu</SubmitButton></div>
          </form>
          {hasToken && <div className="filters" style={{ marginTop: 10 }}><SyncForm back="/fb-ads" primary /><form action={removeMetaToken}><button className="btn danger sm" type="submit">Xoá token</button></form></div>}
          <details className="note"><summary>Cách lấy token</summary>
            <ol>
              <li>Vào business.facebook.com › Cài đặt doanh nghiệp › Người dùng › Người dùng hệ thống › Thêm (vai trò Nhân viên).</li>
              <li>Bấm "Thêm tài sản", chọn các tài khoản quảng cáo, chỉ cấp quyền "Xem hiệu quả".</li>
              <li>Bấm "Tạo mã mới", chọn app của bạn, tick quyền <code>ads_read</code>, chọn thời hạn "Không bao giờ".</li>
              <li>Chép token dán vào ô trên. Không gửi token cho ai khác.</li>
            </ol>
          </details>
        </div>
        <div className="card">
          <h2>Cảnh báo qua Telegram {hasTg && g('telegram_chat_id') ? <span className="tag">Đã cài</span> : null}</h2>
          <form action={saveTelegram}>
            <div className="field"><label htmlFor="tg_token">Token bot (từ @BotFather)</label><input id="tg_token" name="tg_token" type="password" autoComplete="off" placeholder={hasTg ? 'Đã lưu. Dán token mới để thay.' : ''} /></div>
            <div className="field"><label htmlFor="tg_chat">Chat ID của bạn</label><input id="tg_chat" name="tg_chat" defaultValue={g('telegram_chat_id')} placeholder="vd: 123456789" /></div>
            <div className="filters"><SubmitButton>Lưu</SubmitButton></div>
          </form>
          <form action={testTelegram} style={{ marginTop: 10 }}><SubmitButton className="btn sm" pending="Đang gửi…">Gửi tin thử</SubmitButton></form>
          <p className="note">Lấy chat ID: nhắn một tin bất kỳ cho bot của bạn, rồi nhắn cho @userinfobot để xem ID.</p>
        </div>
        <div className="card">
          <h2>Thông tin nhận thanh toán (in trên hoá đơn)</h2>
          <form action={saveBusiness}>
            <div className="row">
              <div className="field"><label htmlFor="biz_name">Tên bạn / đơn vị</label><input id="biz_name" name="biz_name" defaultValue={g('biz_name')} /></div>
              <div className="field"><label htmlFor="biz_phone">Điện thoại</label><input id="biz_phone" name="biz_phone" defaultValue={g('biz_phone')} /></div>
            </div>
            <div className="row">
              <div className="field"><label htmlFor="bank_name">Ngân hàng</label><input id="bank_name" name="bank_name" defaultValue={g('bank_name')} /></div>
              <div className="field"><label htmlFor="bank_account">Số tài khoản</label><input id="bank_account" name="bank_account" defaultValue={g('bank_account')} /></div>
            </div>
            <div className="field"><label htmlFor="bank_holder">Chủ tài khoản</label><input id="bank_holder" name="bank_holder" defaultValue={g('bank_holder')} /></div>
            <div className="field"><label htmlFor="transfer_template">Nội dung chuyển khoản (mẫu)</label><input id="transfer_template" name="transfer_template" defaultValue={g('transfer_template') || DEFAULT_TRANSFER} /></div>
            <p className="note" style={{ marginTop: -4 }}>Dùng các mã: <code>{'{so_hd}'}</code> số hoá đơn, <code>{'{shop}'}</code> tên shop, <code>{'{thang}'}</code> tháng/năm, <code>{'{tu_ngay}'}</code> <code>{'{den_ngay}'}</code> kỳ ngày, <code>{'{tong}'}</code> tổng tiền. Ví dụ: <code>{'{shop} TT QC T{thang}'}</code></p>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ink)', marginBottom: 12 }}><input className="chk" type="checkbox" name="transfer_no_accent" defaultChecked={g('transfer_no_accent') !== '0'} />Bỏ dấu tiếng Việt trong nội dung chuyển khoản (ngân hàng hay tự bỏ dấu)</label>
            <SubmitButton>Lưu</SubmitButton>
          </form>
        </div>
        <div className="card">
          <h2>Google Sheets {gsa ? <span className="tag">Đã cài</span> : <span className="tag warn">Chưa cài</span>}</h2>
          {gsa && <p>Chia sẻ Google Sheet của từng shop cho email này, quyền <b>Người chỉnh sửa</b>:<br /><code style={{ userSelect: 'all', wordBreak: 'break-all' }}>{gsa}</code></p>}
          <form action={saveGoogleKey}>
            <div className="field"><label htmlFor="gsa_json">Nội dung file khoá JSON (tài khoản dịch vụ)</label><textarea id="gsa_json" name="gsa_json" rows={5} autoComplete="off" spellCheck={false} placeholder={gsa ? 'Đã lưu. Dán khoá mới để thay.' : 'Mở file .json tải về, chép toàn bộ nội dung dán vào đây'} required /></div>
            <div className="filters"><SubmitButton>Lưu khoá</SubmitButton></div>
          </form>
          {gsa && <form action={removeGoogleKey} style={{ marginTop: 10 }}><button className="btn danger sm" type="submit">Xoá khoá</button></form>}
          <p className="note">Khoá được mã hoá trước khi lưu. Sau khi cài, dán link Sheet vào mục Thông tin shop. Mỗi lần đồng bộ, bảng chi tiết tự cập nhật lên Sheet.</p>
        </div>
        <div className="card">
          <h2>Đổi mật khẩu</h2>
          <form action={changePassword}>
            <div className="field"><label htmlFor="old">Mật khẩu hiện tại</label><input id="old" name="old" type="password" autoComplete="current-password" required /></div>
            <div className="field"><label htmlFor="new">Mật khẩu mới (ít nhất 10 ký tự)</label><input id="new" name="new" type="password" autoComplete="new-password" minLength={10} required /></div>
            <SubmitButton>Đổi mật khẩu</SubmitButton>
          </form>
          <h2 style={{ marginTop: 22 }}>Dữ liệu mẫu</h2>
          <div className="filters">
            <form action={demoData}><input type="hidden" name="op" value="load" /><button className="btn sm" type="submit">Nạp dữ liệu mẫu</button></form>
            <form action={demoData}><input type="hidden" name="op" value="clear" /><button className="btn sm danger" type="submit">Xoá dữ liệu mẫu</button></form>
          </div>
        </div>
      </div>
      <div className="card scroll" style={{ marginTop: 20 }}>
        <h2>Nhật ký truy cập</h2>
        <table><thead><tr><th>Thời gian</th><th>Hành động</th><th>IP</th><th>Trình duyệt</th></tr></thead>
          <tbody>{logs.map((l) => <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{dt(l.created_at)}</td><td>{l.action}</td><td>{l.ip}</td><td className="muted">{l.user_agent?.slice(0, 80)}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
