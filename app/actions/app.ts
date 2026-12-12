'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { audit, requireUser } from '@/lib/auth';
import { autoAssignByKeyword, one, run, setSetting, getSetting } from '@/lib/db';
import { decrypt, encrypt, hashPassword, verifyPassword } from '@/lib/crypto';
import { metaGet } from '@/lib/meta';
import { clearDemo, syncAll } from '@/lib/sync';
import { loadDemo } from '@/lib/demo';
import { evaluateAlerts } from '@/lib/alerts';
import { sendTelegram } from '@/lib/telegram';
import { adItems, adsetBreakdown, createInvoice, serviceLines, totals } from '@/lib/invoices';
import { balance, type BItem } from '@/lib/balance';
import { addDays, ZERO_DECIMAL } from '@/lib/format';
import { getSetting as gs } from '@/lib/db';

const go = (path: string, kind: 'msg' | 'err', text: string): never => {
  // Làm mới cả layout (thanh trên cùng) sau mỗi thao tác
  revalidatePath('/', 'layout');
  const sep = path.includes('?') ? '&' : '?';
  redirect(`${path}${sep}${kind}=${encodeURIComponent(text)}`);
};
const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
/** Đẩy shop của hoá đơn lên Google Sheets (nếu đã cài). Trả về đoạn thông báo thêm. */
const sheetSync = async (invoiceId: number) => {
  const shop = one<any>('SELECT client_id FROM invoices WHERE id = ?', invoiceId)?.client_id;
  return shop ? (await import('@/lib/gsheets')).pushShopQuiet(shop) : '';
};

export async function syncNow(fd: FormData) {
  await requireUser();
  const back = s(fd, 'back') || '/fb-ads';
  let res: any, err = '';
  try { res = await syncAll(); } catch (e: any) { err = e?.message || String(e); }
  revalidatePath('/', 'layout');
  if (err) go(back, 'err', err);
  go(back, 'msg', `Đã đồng bộ ${res.accounts} tài khoản, ${res.campaigns} chiến dịch.`);
}

export async function saveMetaToken(fd: FormData) {
  await requireUser();
  const token = s(fd, 'token');
  if (token.length < 20) go('/settings', 'err', 'Token không hợp lệ.');
  let me: any, err = '';
  try { me = await metaGet('me', { fields: 'id,name' }, token); } catch (e: any) { err = e.message; }
  if (err) go('/settings', 'err', 'Không kiểm tra được token: ' + err);
  setSetting('meta_token', encrypt(token));
  await audit('Lưu token Meta');
  go('/settings', 'msg', `Đã lưu token (mã hoá) cho "${me.name}". Bấm "Đồng bộ ngay" để lấy dữ liệu.`);
}

export async function removeMetaToken() {
  await requireUser();
  setSetting('meta_token', null);
  await audit('Xoá token Meta');
  go('/settings', 'msg', 'Đã xoá token Meta.');
}

export async function saveTelegram(fd: FormData) {
  await requireUser();
  const token = s(fd, 'tg_token'), chat = s(fd, 'tg_chat');
  if (token) setSetting('telegram_token', encrypt(token));
  setSetting('telegram_chat_id', chat || null);
  await audit('Cập nhật Telegram');
  go('/settings', 'msg', 'Đã lưu cài đặt Telegram.');
}

export async function testTelegram() {
  await requireUser();
  let err = '';
  try {
    if (!getSetting('telegram_token') || !getSetting('telegram_chat_id')) throw new Error('Chưa nhập token bot hoặc chat ID.');
    await sendTelegram('✅ VPT Work: kết nối Telegram thành công.');
  } catch (e: any) { err = e.message; }
  if (err) go('/settings', 'err', err);
  go('/settings', 'msg', 'Đã gửi tin thử. Kiểm tra Telegram.');
}

export async function saveBusiness(fd: FormData) {
  await requireUser();
  for (const k of ['biz_name', 'biz_phone', 'bank_name', 'bank_account', 'bank_holder', 'transfer_template']) setSetting(k, s(fd, k) || null);
  setSetting('transfer_no_accent', fd.get('transfer_no_accent') ? '1' : '0');
  go('/settings', 'msg', 'Đã lưu thông tin nhận thanh toán.');
}

export async function changePassword(fd: FormData) {
  const ses = await requireUser();
  const u = one<any>('SELECT * FROM users WHERE id = ?', ses.user_id);
  if (!verifyPassword(s(fd, 'old'), u.password_hash)) go('/settings', 'err', 'Mật khẩu hiện tại không đúng.');
  const pw = String(fd.get('new') || '');
  if (pw.length < 10) go('/settings', 'err', 'Mật khẩu mới cần ít nhất 10 ký tự.');
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), u.id);
  run('DELETE FROM sessions WHERE user_id = ? AND stage != ?', u.id, 'full');
  await audit('Đổi mật khẩu');
  go('/settings', 'msg', 'Đã đổi mật khẩu.');
}

export async function demoData(fd: FormData) {
  await requireUser();
  if (s(fd, 'op') === 'load') { await loadDemo(); go('/fb-ads', 'msg', 'Đã nạp dữ liệu mẫu.'); }
  clearDemo();
  go('/settings', 'msg', 'Đã xoá dữ liệu mẫu.');
}

export async function updateAccount(fd: FormData) {
  await requireUser();
  const id = s(fd, 'id');
  const tracked = fd.get('tracked') ? 1 : 0;
  run('UPDATE ad_accounts SET tracked = ? WHERE id = ?', tracked, id);
  revalidatePath('/fb-ads/accounts');
  go('/fb-ads/accounts', 'msg', 'Đã cập nhật tài khoản.');
}

export async function saveRules(fd: FormData) {
  await requireUser();
  for (const k of ['status', 'rejected', 'cpa', 'roas', 'cap', 'daily']) {
    const t = fd.get('t_' + k);
    run('UPDATE alert_rules SET enabled = ?, threshold = COALESCE(?, threshold) WHERE key = ?',
      fd.get('e_' + k) ? 1 : 0, t !== null && String(t) !== '' ? Number(String(t).replace(/[^\d.]/g, '')) : null, k);
  }
  await evaluateAlerts(false);
  go('/fb-ads/alerts', 'msg', 'Đã lưu quy tắc.');
}

export async function saveClient(fd: FormData) {
  await requireUser();
  const id = s(fd, 'id');
  const name = s(fd, 'name');
  if (!name) go('/fb-ads/clients', 'err', 'Cần nhập tên shop.');
  const vals = [name, s(fd, 'contact'), s(fd, 'fee_type') === 'fixed' ? 'fixed' : 'percent',
    Number(s(fd, 'fee_value').replace(/[^\d.]/g, '') || 0), Number(s(fd, 'vat_percent').replace(/[^\d.]/g, '') || 0), s(fd, 'note'), s(fd, 'keyword'), s(fd, 'sheet_url') || null];
  let newId = Number(id);
  if (id) run('UPDATE clients SET name=?, contact=?, fee_type=?, fee_value=?, vat_percent=?, note=?, keyword=?, sheet_url=? WHERE id=?', ...vals, newId);
  else newId = Number(run('INSERT INTO clients (name, contact, fee_type, fee_value, vat_percent, note, keyword, sheet_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', ...vals, Date.now()).lastInsertRowid);
  autoAssignByKeyword();
  go(`/fb-ads/clients/${newId}`, 'msg', 'Đã lưu shop.');
}

export async function deleteClient(fd: FormData) {
  await requireUser();
  const id = Number(s(fd, 'id'));
  if (one('SELECT 1 FROM invoices WHERE client_id = ?', id)) go(`/fb-ads/clients/${id}`, 'err', 'Shop đã có hoá đơn, không xoá được.');
  run('UPDATE campaigns SET client_id = NULL WHERE client_id = ?', id);
  run('DELETE FROM clients WHERE id = ?', id);
  go('/fb-ads/clients', 'msg', 'Đã xoá shop.');
}

export async function setShopCampaigns(fd: FormData) {
  await requireUser();
  const id = Number(s(fd, 'id'));
  const add = fd.getAll('add').map(String), remove = fd.getAll('remove').map(String);
  for (const c of add) run('UPDATE campaigns SET client_id = ? WHERE id = ?', id, c);
  for (const c of remove) run('UPDATE campaigns SET client_id = NULL WHERE id = ? AND client_id = ?', c, id);
  go(`/fb-ads/clients/${id}`, 'msg', `Đã thêm ${add.length}, bỏ ${remove.length} chiến dịch.`);
}

export async function makeInvoice(fd: FormData) {
  await requireUser();
  const ids = fd.getAll('campaign').map(String);
  let id = 0, err = '';
  try {
    id = createInvoice({ clientId: Number(s(fd, 'client')), periodType: s(fd, 'period'), from: s(fd, 'from'), to: s(fd, 'to'), campaignIds: ids, note: s(fd, 'note') });
  } catch (e: any) { err = e.message; }
  if (err) go('/fb-ads/invoices', 'err', err);
  await audit('Tạo hoá đơn #' + id);
  const gs = await sheetSync(id);
  if (gs) go(`/fb-ads/invoices/${id}`, gs.includes('Chưa') ? 'err' : 'msg', 'Đã lập hoá đơn.' + gs);
  redirect(`/fb-ads/invoices/${id}`);
}

export async function setInvoiceStatus(fd: FormData) {
  await requireUser();
  const id = Number(s(fd, 'id'));
  const paid = s(fd, 'status') === 'paid';
  run('UPDATE invoices SET status = ?, paid_at = ? WHERE id = ?', paid ? 'paid' : 'unpaid', paid ? Date.now() : null, id);
  revalidatePath('/fb-ads/invoices');
  go(`/fb-ads/invoices/${id}`, 'msg', (paid ? 'Đã đánh dấu đã thanh toán.' : 'Đã chuyển về chưa thanh toán.') + await sheetSync(id));
}

export async function deleteInvoice(fd: FormData) {
  await requireUser();
  const id = Number(s(fd, 'id'));
  const shop = one<any>('SELECT client_id FROM invoices WHERE id = ?', id)?.client_id;
  run('DELETE FROM invoices WHERE id = ?', id);
  const gs = shop ? await (await import('@/lib/gsheets')).pushShopQuiet(shop) : '';
  go('/fb-ads/invoices', 'msg', 'Đã xoá hoá đơn.' + gs);
}

export async function checkTokenStillValid() {
  await requireUser();
  const enc = getSetting('meta_token');
  if (!enc) return null;
  try { const me = await metaGet('me', { fields: 'name' }, decrypt(enc)); return me.name as string; } catch { return null; }
}

export async function updateInvoice(fd: FormData) {
  await requireUser();
  const id = Number(s(fd, 'id'));
  const v = one<any>('SELECT * FROM invoices WHERE id = ?', id);
  if (!v) go('/fb-ads/invoices', 'err', 'Không tìm thấy hoá đơn.');
  const d = JSON.parse(v.data_json);
  const k = ZERO_DECIMAL.has(v.currency) ? 1 : 100; // làm việc với số nguyên (đồng hoặc cent)
  const n = (x: string) => Number(String(x).trim().replace(',', '.')) || 0;
  const m = (x: string) => Math.round(n(x) * k); // sang đơn vị nhỏ nhất
  const toMinor = (x: number) => Math.round((Number(x) || 0) * k);
  const from = s(fd, 'date_from') || v.date_from, to = s(fd, 'date_to') || v.date_to;

  // Dòng chiến dịch và nhóm quảng cáo (chỉ quảng cáo thật)
  const ads = adItems(d);
  const work: { item: any; b: BItem }[] = [];
  const cnt = Number(s(fd, 'item_count'));
  let removed = 0;
  for (let i = 0; i < cnt; i++) {
    const old = ads[i] || {};
    if (fd.get(`del_${i}`)) { removed += toMinor(old.spend); continue; }
    const item: any = { ...old, name: s(fd, `name_${i}`) || old.name, account_name: s(fd, `acc_${i}`), results: n(s(fd, `res_${i}`)) };
    const ac = Number(s(fd, `as_count_${i}`) || 0);
    const adsets: any[] = [];
    const bad: { spend: number; oldSpend: number }[] = [];
    for (let j = 0; j < ac; j++) {
      const oa = (old.adsets || [])[j] || {};
      adsets.push({ ...oa, name: s(fd, `as_name_${i}_${j}`) || oa.name, results: n(s(fd, `as_res_${i}_${j}`)) });
      bad.push({ spend: m(s(fd, `as_spend_${i}_${j}`)), oldSpend: toMinor(oa.spend) });
    }
    item.adsets = adsets;
    work.push({ item, b: { spend: m(s(fd, `spend_${i}`)), oldSpend: toMinor(old.spend), adsets: bad } });
  }

  // Dịch vụ / chi phí khác: tách riêng, không đụng tới chi tiêu theo ngày
  const services: any[] = [];
  const oldSvc = serviceLines(d);
  for (let i = 0; i < oldSvc.length; i++) {
    if (fd.get(`svc_del_${i}`)) continue;
    const name = s(fd, `svc_name_${i}`) || oldSvc[i].name;
    services.push({ name, note: s(fd, `svc_note_${i}`), amount: n(s(fd, `svc_amount_${i}`)) });
  }
  for (let i = 0; i < 3; i++) {
    const name = s(fd, `new_svc_name_${i}`);
    if (name) services.push({ name, note: s(fd, `new_svc_note_${i}`), amount: n(s(fd, `new_svc_amount_${i}`)) });
  }

  // Lấy lại nhóm quảng cáo từ dữ liệu đồng bộ (nếu chọn), rồi khớp với tiền chiến dịch
  if (fd.get('refresh_adsets')) {
    for (const w of work) {
      if (!w.item.campaign_id || String(w.item.campaign_id).startsWith('manual_')) continue;
      const fresh = adsetBreakdown(w.item.campaign_id, from, to);
      w.item.adsets = fresh;
      const vals = fresh.map((a: any) => toMinor(a.spend));
      w.b.adsets = vals.map((x: number) => ({ spend: x, oldSpend: x }));
    }
  }

  // Chi tiêu theo ngày (có thể đổi khoảng ngày)
  const oldMap = new Map<string, number>((d.daily || []).map((x: any) => [x.date, toMinor(x.spend)]));
  const dates: string[] = [];
  for (let dd = from; dd <= to && dates.length < 400; dd = addDays(dd, 1)) dates.push(dd);
  const rangeChanged = from !== v.date_from || to !== v.date_to;
  const oldDays = dates.map((dt) => oldMap.get(dt) || 0);
  const days = rangeChanged ? oldDays.slice() : dates.map((dt, idx) => (fd.get(`day_${dt}`) !== null ? m(s(fd, `day_${dt}`)) : oldDays[idx]));

  // Xoá hoặc thêm dòng cũng tính là sửa tổng các dòng
  // Ngày luôn khớp với tổng tiền chiến dịch (dịch vụ khác không tính vào)
  const res = balance(work.map((w) => w.b), days, oldDays, removed > 0);
  work.forEach((w, i) => {
    w.item.spend = res.items[i].spend / k;
    (w.item.adsets || []).forEach((a: any, j: number) => (a.spend = res.items[i].adsets[j]?.spend / k || 0));
  });
  d.items = work.map((w) => w.item);
  d.services = services;
  d.daily = dates.map((dt, i) => ({ date: dt, spend: res.days[i] / k }));

  // Khoản điều chỉnh (âm là giảm giá)
  const adjustments: any[] = [];
  for (let i = 0; i < 5; i++) {
    const label = s(fd, `adj_label_${i}`);
    const amount = n(s(fd, `adj_amount_${i}`));
    if (label && amount) adjustments.push({ label, amount });
  }
  d.adjustments = adjustments;
  d.client = { name: s(fd, 'client_name') || d.client.name, contact: s(fd, 'client_contact') };
  d.fee_type = s(fd, 'fee_type') === 'fixed' ? 'fixed' : 'percent';
  d.fee_value = n(s(fd, 'fee_value'));
  d.vat_percent = n(s(fd, 'vat_percent'));
  d.note = s(fd, 'note');
  d.transfer_content = s(fd, 'transfer_content');
  if (fd.get('refresh_seller')) {
    d.seller = { name: gs('biz_name') || '', phone: gs('biz_phone') || '', bank_name: gs('bank_name') || '', bank_account: gs('bank_account') || '', bank_holder: gs('bank_holder') || '' };
  }
  const t = totals(d);
  run('UPDATE invoices SET data_json = ?, spend = ?, fee = ?, vat = ?, total = ?, date_from = ?, date_to = ? WHERE id = ?',
    JSON.stringify(d), t.spend, t.fee, t.vat, t.total, from, to, id);
  await audit('Sửa hoá đơn ' + v.number);
  go(`/fb-ads/invoices/${id}`, 'msg', 'Đã lưu. Chi tiêu theo ngày, chiến dịch và nhóm đã được cân đối lại.' + await sheetSync(id));
}

export async function saveGoogleKey(fd: FormData) {
  await requireUser();
  let k: any, err = '';
  try { k = (await import('@/lib/gsheets')).parseServiceAccount(s(fd, 'gsa_json')); } catch (e: any) { err = e?.message || 'JSON không hợp lệ'; }
  if (err) go('/settings', 'err', 'Khoá Google không hợp lệ: ' + err);
  setSetting('gsa_key', encrypt(JSON.stringify({ client_email: k.client_email, private_key: k.private_key, token_uri: k.token_uri })));
  (globalThis as any).__gtok = null;
  await audit('Lưu khoá Google Sheets');
  go('/settings', 'msg', `Đã lưu khoá. Hãy chia sẻ Google Sheet cho ${k.client_email} (quyền Người chỉnh sửa).`);
}

export async function removeGoogleKey() {
  await requireUser();
  setSetting('gsa_key', null);
  (globalThis as any).__gtok = null;
  await audit('Xoá khoá Google Sheets');
  go('/settings', 'msg', 'Đã xoá khoá Google.');
}

export async function pushShopNow(fd: FormData) {
  await requireUser();
  const id = Number(s(fd, 'id'));
  const { pushShop } = await import('@/lib/gsheets');
  let msg = '', err = '';
  try { msg = await pushShop(id); } catch (e: any) {
    err = String(e?.message || e);
    setSetting(`sheet_status_${id}`, JSON.stringify({ at: Date.now(), ok: false, msg: err.slice(0, 300) }));
  }
  if (err) go(`/fb-ads/clients/${id}`, 'err', err);
  go(`/fb-ads/clients/${id}`, 'msg', msg + '.');
}
