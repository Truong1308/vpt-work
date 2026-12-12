import SubmitButton from './SubmitButton';
import { saveClient } from '@/app/actions/app';

export default function ShopForm({ c }: { c?: any }) {
  return (
    <form action={saveClient}>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="field"><label htmlFor="name">Tên shop</label><input id="name" name="name" defaultValue={c?.name} required /></div>
      <div className="field"><label htmlFor="contact">Chủ shop / liên hệ</label><input id="contact" name="contact" defaultValue={c?.contact || ''} placeholder="Tên, số điện thoại" /></div>
      <div className="field"><label htmlFor="keyword">Từ khoá tự gán chiến dịch (cách nhau bằng dấu phẩy)</label><input id="keyword" name="keyword" defaultValue={c?.keyword || ''} placeholder="vd: lan hồ điệp, kami" /></div>
      <div className="row">
        <div className="field"><label htmlFor="fee_type">Phí dịch vụ</label><select id="fee_type" name="fee_type" defaultValue={c?.fee_type || 'percent'}><option value="percent">% trên tiền chạy</option><option value="fixed">Số tiền cố định mỗi hoá đơn</option></select></div>
        <div className="field"><label htmlFor="fee_value">Mức phí</label><input id="fee_value" name="fee_value" type="number" step="any" min="0" defaultValue={c?.fee_value ?? 0} /></div>
        <div className="field"><label htmlFor="vat">VAT (%)</label><input id="vat" name="vat_percent" type="number" step="any" min="0" defaultValue={c?.vat_percent ?? 0} /></div>
      </div>
      <div className="field"><label htmlFor="sheet_url">Link Google Sheet (tuỳ chọn)</label><input id="sheet_url" name="sheet_url" defaultValue={c?.sheet_url || ''} placeholder="https://docs.google.com/spreadsheets/d/…" /></div>
      <div className="field"><label htmlFor="note">Ghi chú in trên hoá đơn</label><textarea id="note" name="note" defaultValue={c?.note || ''} /></div>
      <SubmitButton>{c ? 'Lưu shop' : 'Thêm shop'}</SubmitButton>
    </form>
  );
}
