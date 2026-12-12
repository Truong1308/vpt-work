import { all } from './db';
import { addDays, monthStart, ymd } from './format';

export type AccStat = {
  id: string; name: string; status: number; currency: string; amount_spent: number; spend_cap: number;
  tracked: number; client_id: number | null; client_name: string | null;
  spend_today: number; spend_month: number; spend_7d: number; value_7d: number; value_month: number;
  results_today: number; results_month: number;
};

export function accountStats(onlyTracked = true): AccStat[] {
  const t = ymd(), m = monthStart(t), w = addDays(t, -6);
  return all<AccStat>(`
    SELECT a.id, a.name, a.status, a.currency, a.amount_spent, a.spend_cap, a.tracked, a.client_id, c.name AS client_name,
      COALESCE(SUM(CASE WHEN i.date = ? THEN i.spend END), 0) AS spend_today,
      COALESCE(SUM(CASE WHEN i.date >= ? THEN i.spend END), 0) AS spend_month,
      COALESCE(SUM(CASE WHEN i.date >= ? THEN i.spend END), 0) AS spend_7d,
      COALESCE(SUM(CASE WHEN i.date >= ? THEN i.purchase_value END), 0) AS value_7d,
      COALESCE(SUM(CASE WHEN i.date >= ? THEN i.purchase_value END), 0) AS value_month,
      COALESCE(SUM(CASE WHEN i.date = ? THEN i.results END), 0) AS results_today,
      COALESCE(SUM(CASE WHEN i.date >= ? THEN i.results END), 0) AS results_month
    FROM ad_accounts a
    LEFT JOIN clients c ON c.id = a.client_id
    LEFT JOIN insights_daily i ON i.account_id = a.id
    ${onlyTracked ? 'WHERE a.tracked = 1' : ''}
    GROUP BY a.id ORDER BY spend_month DESC, a.name`, t, m, w, w, m, t, m);
}

export type CampStat = {
  id: string; account_id: string; account_name: string; currency: string; name: string; status: string; effective_status: string;
  daily_budget: number | null; spend_today: number; results_today: number; spend_7d: number; value_7d: number; results_7d: number; rejected: number;
};

export function campaignStats(f: { account?: string; status?: string; q?: string } = {}): CampStat[] {
  const t = ymd(), w = addDays(t, -6);
  const where: string[] = ['a.tracked = 1'];
  const p: any[] = [t, t, w, w, w];
  if (f.account) { where.push('c.account_id = ?'); p.push(f.account); }
  if (f.status === 'active') where.push("c.effective_status = 'ACTIVE'");
  if (f.status === 'paused') where.push("c.effective_status IN ('PAUSED','CAMPAIGN_PAUSED','ADSET_PAUSED')");
  if (f.status === 'issues') where.push("(c.effective_status IN ('WITH_ISSUES','DISAPPROVED','PENDING_BILLING_INFO') OR EXISTS (SELECT 1 FROM disapproved_ads d WHERE d.campaign_id = c.id))");
  if (f.q) { where.push('c.name LIKE ?'); p.push('%' + f.q + '%'); }
  return all<CampStat>(`
    SELECT c.id, c.account_id, a.name AS account_name, a.currency, c.name, c.status, c.effective_status, c.daily_budget,
      COALESCE(SUM(CASE WHEN i.date = ? THEN i.spend END), 0) AS spend_today,
      COALESCE(SUM(CASE WHEN i.date = ? THEN i.results END), 0) AS results_today,
      COALESCE(SUM(CASE WHEN i.date >= ? THEN i.spend END), 0) AS spend_7d,
      COALESCE(SUM(CASE WHEN i.date >= ? THEN i.purchase_value END), 0) AS value_7d,
      COALESCE(SUM(CASE WHEN i.date >= ? THEN i.results END), 0) AS results_7d,
      (SELECT COUNT(*) FROM disapproved_ads d WHERE d.campaign_id = c.id) AS rejected
    FROM campaigns c
    JOIN ad_accounts a ON a.id = c.account_id
    LEFT JOIN insights_daily i ON i.campaign_id = c.id
    WHERE ${where.join(' AND ')}
    GROUP BY c.id
    HAVING c.effective_status NOT IN ('DELETED','ARCHIVED') OR spend_7d > 0
    ORDER BY spend_today DESC, spend_7d DESC, c.name`, ...p);
}

/** Chi tiêu theo ngày, 30 ngày gần nhất, tách theo tài khoản */
export function dailySeries(days = 30) {
  const t = ymd(), from = addDays(t, -(days - 1));
  const rows = all<{ account_id: string; date: string; spend: number }>(`
    SELECT i.account_id, i.date, SUM(i.spend) AS spend FROM insights_daily i
    JOIN ad_accounts a ON a.id = i.account_id AND a.tracked = 1
    WHERE i.date >= ? GROUP BY i.account_id, i.date`, from);
  const dates = Array.from({ length: days }, (_, k) => addDays(from, k));
  return { dates, rows };
}
