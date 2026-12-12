import { all, db, run } from './db';
import { ACCOUNT_STATUS, money, num, ymd } from './format';
import { accountStats, campaignStats } from './stats';
import { sendTelegram } from './telegram';

export const RULE_LABEL: Record<string, { label: string; unit?: string }> = {
  status: { label: 'Tài khoản bị vô hiệu hoá, nợ thanh toán hoặc bị hạn chế' },
  rejected: { label: 'Có quảng cáo bị từ chối' },
  cpa: { label: 'CPA hôm nay của chiến dịch vượt', unit: '₫' },
  roas: { label: 'ROAS 7 ngày của tài khoản thấp hơn', unit: '' },
  cap: { label: 'Đã dùng giới hạn chi tiêu của tài khoản quá', unit: '%' },
  daily: { label: 'Tổng chi tiêu hôm nay vượt', unit: '₫' },
};

export type Issue = { rule: string; object_id: string; title: string; detail: string };

export function rules() {
  return all<{ key: string; enabled: number; threshold: number | null }>('SELECT * FROM alert_rules');
}

export function currentIssues(): Issue[] {
  const R = Object.fromEntries(rules().map((r) => [r.key, r]));
  const on = (k: string) => R[k]?.enabled;
  const th = (k: string) => Number(R[k]?.threshold ?? 0);
  const out: Issue[] = [];
  const accs = accountStats();

  for (const a of accs) {
    if (on('status') && ![1, 201].includes(a.status)) {
      out.push({ rule: 'status', object_id: a.id, title: `${a.name}: ${ACCOUNT_STATUS[a.status] || 'Trạng thái ' + a.status}`,
        detail: a.status === 3 || a.status === 8 ? 'Kiểm tra phương thức thanh toán trong Trình quản lý quảng cáo.' : 'Mở mục Chất lượng tài khoản để xem lý do và kháng nghị.' });
    }
    if (on('roas') && a.spend_7d > 0 && a.value_7d > 0 && a.value_7d / a.spend_7d < th('roas')) {
      out.push({ rule: 'roas', object_id: a.id, title: `${a.name}: ROAS 7 ngày ${num(a.value_7d / a.spend_7d, 2)}`, detail: `Thấp hơn ngưỡng ${num(th('roas'), 2)}.` });
    }
    if (on('cap') && a.spend_cap > 0) {
      const pc = (a.amount_spent / a.spend_cap) * 100;
      if (pc >= th('cap')) out.push({ rule: 'cap', object_id: a.id, title: `${a.name}: đã dùng ${num(pc, 0)}% giới hạn chi tiêu`, detail: `Còn ${money(a.spend_cap - a.amount_spent, a.currency)} trước khi quảng cáo dừng.` });
    }
  }
  if (on('rejected')) {
    for (const r of all<any>(`SELECT d.account_id, a.name, COUNT(*) n, GROUP_CONCAT(d.name, ', ') names FROM disapproved_ads d
                              JOIN ad_accounts a ON a.id = d.account_id AND a.tracked = 1 GROUP BY d.account_id`)) {
      out.push({ rule: 'rejected', object_id: r.account_id, title: `${r.name}: ${r.n} quảng cáo bị từ chối`, detail: String(r.names).slice(0, 160) });
    }
  }
  if (on('cpa')) {
    for (const c of campaignStats()) {
      if (c.spend_today <= 0) continue;
      if (c.results_today > 0 && c.spend_today / c.results_today > th('cpa'))
        out.push({ rule: 'cpa', object_id: c.id, title: `${c.name}: CPA ${money(c.spend_today / c.results_today, c.currency)}`, detail: `Vượt ngưỡng ${money(th('cpa'), c.currency)} (${c.account_name}).` });
      else if (c.results_today === 0 && c.spend_today > th('cpa'))
        out.push({ rule: 'cpa', object_id: c.id, title: `${c.name}: đã chi ${money(c.spend_today, c.currency)}, chưa có kết quả`, detail: `Tài khoản ${c.account_name}.` });
    }
  }
  if (on('daily')) {
    const total = accs.reduce((s, a) => s + a.spend_today, 0);
    if (total > th('daily')) out.push({ rule: 'daily', object_id: 'all', title: `Tổng chi hôm nay ${money(total)}`, detail: `Vượt ngưỡng ${money(th('daily'))}.` });
  }
  return out;
}

/** Ghi cảnh báo mới (mỗi vấn đề tối đa 1 lần/ngày) và gửi Telegram */
export async function evaluateAlerts(notify: boolean) {
  const issues = currentIssues();
  const day = ymd();
  const fresh: Issue[] = [];
  const ins = db().prepare('INSERT OR IGNORE INTO alerts (rule_key, object_id, day, message, created_at) VALUES (?, ?, ?, ?, ?)');
  for (const i of issues) {
    const r = ins.run(i.rule, i.object_id, day, `${i.title}. ${i.detail}`, Date.now());
    if (Number(r.changes) > 0) fresh.push(i);
  }
  if (notify && fresh.length) {
    const text = '⚠️ VPT Work · FB Ads Control\n\n' + fresh.map((i) => `• ${i.title}\n  ${i.detail}`).join('\n');
    try { await sendTelegram(text.slice(0, 4000)); } catch (e) { console.error(e); }
  }
  run('DELETE FROM alerts WHERE created_at < ?', Date.now() - 90 * 86400_000);
  return fresh;
}
