import Link from 'next/link';
import { Fragment } from 'react';
import { dmy } from '@/lib/format';
import { notFound } from 'next/navigation';
import SubmitButton from '@/components/SubmitButton';
import { one } from '@/lib/db';
import { updateInvoice } from '@/app/actions/app';
import { adItems, serviceLines, transferContent } from '@/lib/invoices';

export default async function EditInvoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = one<any>('SELECT * FROM invoices WHERE id = ?', Number(id));
  if (!v) notFound();
  const d = JSON.parse(v.data_json);
  const ads = adItems(d);
  const svcs = serviceLines(d);
  const adj = [...(d.adjustments || []), ...Array(Math.max(0, 5 - (d.adjustments || []).length)).fill({ label: '', amount: '' })].slice(0, 5);
  const cell = { width: '100%' } as const;
  return (
    <>
      <div className="top"><div>
        <p className="sub" style={{ margin: 0 }}><Link href={`/fb-ads/invoices/${v.id}`}>{v.number}</Link> ›</p>
        <h1>Sửa hoá đơn</h1>
        <p className="sub">Tổng tiền được tính lại khi lưu. Số liệu chi tiêu gốc từ Meta không bị thay đổi, chỉ hoá đơn này thay đổi.</p>
      </div></div>
      <form action={updateInvoice}>
        <input type="hidden" name="id" value={v.id} />
        <input type="hidden" name="item_count" value={ads.length} />
        <div className="card">
          <h2>Thông tin chung</h2>
          <div className="row">
            <div className="field"><label htmlFor="client_name">Gửi đến (shop)</label><input id="client_name" name="client_name" defaultValue={d.client.name} /></div>
            <div className="field"><label htmlFor="client_contact">Liên hệ</label><input id="client_contact" name="client_contact" defaultValue={d.client.contact || ''} /></div>
          </div>
          <div className="row">
            <div className="field"><label htmlFor="date_from">Từ ngày</label><input id="date_from" type="date" name="date_from" defaultValue={v.date_from} /></div>
            <div className="field"><label htmlFor="date_to">Đến ngày</label><input id="date_to" type="date" name="date_to" defaultValue={v.date_to} /></div>
          </div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ink)' }}><input className="chk" type="checkbox" name="refresh_seller" defaultChecked={!d.seller?.name && !d.seller?.bank_account} />Lấy lại thông tin bên cung cấp và chuyển khoản từ Cài đặt</label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ink)', marginTop: 8 }}><input className="chk" type="checkbox" name="refresh_adsets" defaultChecked={ads.some((x: any) => !x.adsets)} />Lấy lại chi tiết chi phí theo nhóm quảng cáo (theo kỳ ngày ở trên)</label>
        </div>

        <div className="card scroll">
          <h2>Các dòng chiến dịch quảng cáo</h2>
          <table>
            <thead><tr><th>Xoá</th><th>Tên dòng</th><th>Tài khoản QC</th><th className="n">Kết quả</th><th className="n">Chi tiêu</th></tr></thead>
            <tbody>
              {ads.map((x: any, i: number) => (
                <Fragment key={i}>
                  <tr>
                    <td><input className="chk" type="checkbox" name={`del_${i}`} aria-label="Xoá dòng" /><input type="hidden" name={`as_count_${i}`} value={(x.adsets || []).length} /></td>
                    <td><input style={cell} name={`name_${i}`} defaultValue={x.name} /></td>
                    <td><input style={cell} name={`acc_${i}`} defaultValue={x.account_name || ''} /></td>
                    <td><input style={{ width: '7em', textAlign: 'right' }} type="number" step="any" name={`res_${i}`} defaultValue={x.results || 0} /></td>
                    <td><input style={{ width: '10em', textAlign: 'right', fontWeight: 600 }} type="number" step="any" name={`spend_${i}`} defaultValue={x.spend} /></td>
                  </tr>
                  {(x.adsets || []).map((a: any, j: number) => (
                    <tr key={j} style={{ background: 'var(--soft)' }}>
                      <td className="muted" style={{ textAlign: 'right' }}>↳</td>
                      <td><input style={cell} name={`as_name_${i}_${j}`} defaultValue={a.name} aria-label="Tên nhóm quảng cáo" /></td>
                      <td className="muted">Nhóm quảng cáo</td>
                      <td><input style={{ width: '7em', textAlign: 'right' }} type="number" step="any" name={`as_res_${i}_${j}`} defaultValue={a.results || 0} aria-label="Kết quả nhóm" /></td>
                      <td><input style={{ width: '10em', textAlign: 'right' }} type="number" step="any" name={`as_spend_${i}_${j}`} defaultValue={a.spend} aria-label="Chi tiêu nhóm" /></td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card scroll">
          <h2>Dịch vụ / chi phí khác</h2>
          <p className="note" style={{ marginTop: 0 }}>Ví dụ phí thiết kế, phí quản lý, Quality Control Service. Các khoản này ghi riêng trên hoá đơn, không tính vào tiền quảng cáo và không chia vào chi tiêu theo ngày.</p>
          <table>
            <thead><tr><th>Xoá</th><th>Tên khoản</th><th>Ghi chú</th><th className="n">Số tiền</th></tr></thead>
            <tbody>
              {svcs.map((x: any, i: number) => (
                <tr key={i}>
                  <td><input className="chk" type="checkbox" name={`svc_del_${i}`} aria-label="Xoá khoản" /></td>
                  <td><input style={cell} name={`svc_name_${i}`} defaultValue={x.name} /></td>
                  <td><input style={cell} name={`svc_note_${i}`} defaultValue={x.note || ''} /></td>
                  <td><input style={{ width: '10em', textAlign: 'right' }} type="number" step="any" name={`svc_amount_${i}`} defaultValue={x.amount} /></td>
                </tr>
              ))}
              {[0, 1, 2].map((i) => (
                <tr key={'n' + i}>
                  <td className="muted">Thêm</td>
                  <td><input style={cell} name={`new_svc_name_${i}`} placeholder="Khoản mới (để trống nếu không cần)" /></td>
                  <td><input style={cell} name={`new_svc_note_${i}`} /></td>
                  <td><input style={{ width: '10em', textAlign: 'right' }} type="number" step="any" name={`new_svc_amount_${i}`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2>Chi tiêu theo ngày</h2>
          <p className="note" style={{ marginTop: 0 }}>Chỉ gồm tiền quảng cáo của các chiến dịch, tổng luôn bằng {ads.length ? 'tổng các dòng chiến dịch' : 'tiền quảng cáo'}.</p>
          <div className="daygrid">
            {(d.daily || []).map((x: any) => (
              <label key={x.date} className="dayin"><span>{dmy(x.date)}</span><input type="number" step="any" min="0" name={`day_${x.date}`} defaultValue={x.spend} /></label>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>Cách website cân đối số liệu khi lưu</h2>
          <ul className="note" style={{ margin: 0, paddingLeft: 18 }}>
            <li>Sửa chi tiêu một <b>nhóm quảng cáo</b>: tiền chiến dịch tự bằng tổng các nhóm.</li>
            <li>Sửa chi tiêu một <b>chiến dịch</b>: phần tăng hoặc giảm chia cho các nhóm của nó theo tỉ lệ chi tiêu.</li>
            <li>Tổng tiền chiến dịch tăng hoặc giảm (kể cả xoá dòng): phần chênh lệch <b>chia đều cho các ngày</b> trong kỳ. Ngày nào về 0 thì phần còn lại chia cho các ngày khác.</li>
            <li>Chỉ sửa <b>theo ngày</b>: phần chênh lệch chia cho các chiến dịch theo tỉ lệ chi tiêu, rồi xuống các nhóm.</li>
            <li>Sửa cả dòng lẫn ngày trong một lần lưu: tổng của các dòng được ưu tiên, các ngày được chỉnh cho khớp. Số tiền làm tròn đến đồng.</li>
          </ul>
        </div>

        <div className="grid2e">
          <div className="card">
            <h2>Phí và thuế</h2>
            <div className="row">
              <div className="field"><label htmlFor="fee_type">Phí dịch vụ</label><select id="fee_type" name="fee_type" defaultValue={d.fee_type}><option value="percent">% trên tiền chạy</option><option value="fixed">Số tiền cố định</option></select></div>
              <div className="field"><label htmlFor="fee_value">Mức phí</label><input id="fee_value" name="fee_value" type="number" step="any" min="0" defaultValue={d.fee_value || 0} /></div>
              <div className="field"><label htmlFor="vat_percent">VAT (%)</label><input id="vat_percent" name="vat_percent" type="number" step="any" min="0" defaultValue={d.vat_percent || 0} /></div>
            </div>
            <div className="field"><label htmlFor="transfer_content">Nội dung chuyển khoản riêng cho hoá đơn này</label><input id="transfer_content" name="transfer_content" defaultValue={d.transfer_content || ''} placeholder={`Để trống: dùng mẫu (${transferContent(v, d)})`} /></div>
            <div className="field"><label htmlFor="note">Ghi chú</label><textarea id="note" name="note" defaultValue={d.note || ''} /></div>
          </div>
          <div className="card">
            <h2>Khoản cộng thêm hoặc giảm giá</h2>
            <p className="note" style={{ marginTop: 0 }}>Nhập số âm để giảm giá, ví dụ -500000. Để trống dòng không dùng.</p>
            {adj.map((a: any, i: number) => (
              <div className="row" key={i}>
                <div className="field"><label htmlFor={`adj_label_${i}`}>Nội dung</label><input id={`adj_label_${i}`} name={`adj_label_${i}`} defaultValue={a.label} placeholder={i === 0 ? 'vd: Giảm giá khách quen' : ''} /></div>
                <div className="field" style={{ flex: '0 1 11em' }}><label htmlFor={`adj_amount_${i}`}>Số tiền</label><input id={`adj_amount_${i}`} name={`adj_amount_${i}`} type="number" step="any" defaultValue={a.amount} /></div>
              </div>
            ))}
          </div>
        </div>
        <div className="filters" style={{ marginTop: 20 }}>
          <SubmitButton>Lưu hoá đơn</SubmitButton>
          <Link className="btn" href={`/fb-ads/invoices/${v.id}`}>Huỷ</Link>
        </div>
      </form>
    </>
  );
}
