import { autoAssignByKeyword, one, run, setSetting, tx } from './db';
import { addDays, ymd } from './format';
import { evaluateAlerts } from './alerts';

/** Nạp dữ liệu mẫu để xem thử giao diện trước khi kết nối Meta */
export async function loadDemo() {
  const t = ymd(), now = Date.now();
  const accs = [
    ['act_demo1', 'Shop chính (mẫu)', 1, 61_000_000, 80_000_000],
    ['act_demo2', 'Dự phòng (mẫu)', 1, 6_300_000, 15_000_000],
    ['act_demo3', 'Livestream (mẫu)', 2, 12_300_000, 30_000_000],
    ['act_demo4', 'Test sản phẩm (mẫu)', 3, 4_100_000, 10_000_000],
  ] as const;
  const camps = [
    ['c_demo1', 'act_demo1', 'Chuyển đổi - Lan hồ điệp Tết', 'ACTIVE', 800000, 1.0, 95000, 3.9],
    ['c_demo2', 'act_demo1', 'Tin nhắn - Bộ quà tặng', 'ACTIVE', 600000, 0.75, 98000, 3.1],
    ['c_demo3', 'act_demo1', 'Retarget - Khách xem 30 ngày', 'ACTIVE', 500000, 0.65, 74000, 4.6],
    ['c_demo4', 'act_demo1', 'Video - Thương hiệu', 'PAUSED', 300000, 0.3, 0, 0],
    ['c_demo5', 'act_demo2', 'Chuyển đổi - Sản phẩm mới', 'ACTIVE', 400000, 0.5, 210000, 1.6],
    ['c_demo6', 'act_demo3', 'Livestream tối thứ 7', 'PAUSED', 1000000, 0.9, 120000, 2.9],
    ['c_demo7', 'act_demo4', 'Test mẫu chậu sứ', 'PAUSED', 200000, 0.25, 130000, 2.1],
  ] as const;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  tx(() => {
    for (const [id, name, st, spent, cap] of accs)
      run(`INSERT OR REPLACE INTO ad_accounts (id, name, status, disable_reason, currency, amount_spent, spend_cap, balance, tracked, updated_at)
           VALUES (?, ?, ?, 0, 'VND', ?, ?, 0, 1, ?)`, id, name, st, spent, cap, now);
    for (const [id, acc, name, st, bud, scale, cpa, roas] of camps) {
      run(`INSERT OR REPLACE INTO campaigns (id, account_id, name, objective, status, effective_status, daily_budget, updated_at)
           VALUES (?, ?, ?, 'OUTCOME_SALES', ?, ?, ?, ?)`, id, acc, name, st, st, bud, now);
      for (let d = 0; d < 75; d++) {
        const date = addDays(t, -d);
        const stopped = (acc === 'act_demo3' && d < 5) || (acc === 'act_demo4' && d < 3) || (st === 'PAUSED' && acc === 'act_demo1' && d < 10);
        const spend = stopped ? 0 : Math.round((bud * (0.7 + rnd() * 0.4)) * scale / 1000) * 1000;
        const results = cpa ? Math.round(spend / cpa) : 0;
        const impr = Math.round(spend / 180 * (0.8 + rnd() * 0.4));
        run(`INSERT OR REPLACE INTO insights_daily (campaign_id, account_id, date, spend, results, purchase_value, reach, impressions, messages) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id, acc, date, spend, results, Math.round(spend * roas * (0.85 + rnd() * 0.3)), Math.round(impr * 0.7), impr, results);
        const a1 = Math.round(spend * 0.6), r1 = Math.round(results * 0.6);
        run(`INSERT OR REPLACE INTO adset_daily (adset_id, adset_name, campaign_id, account_id, date, spend, results) VALUES (?, ?, ?, ?, ?, ?, ?)`, id + '_a', 'Nhóm 1 - Nữ 25-45', id, acc, date, a1, r1);
        run(`INSERT OR REPLACE INTO adset_daily (adset_id, adset_name, campaign_id, account_id, date, spend, results) VALUES (?, ?, ?, ?, ?, ?, ?)`, id + '_b', 'Nhóm 2 - Lookalike', id, acc, date, spend - a1, results - r1);
      }
    }
    run(`INSERT OR REPLACE INTO disapproved_ads (id, account_id, campaign_id, name, updated_at) VALUES ('ad_demo1', 'act_demo4', 'c_demo7', 'Ảnh chậu sứ có chữ quá nhiều', ?)`, now);
  });
    // Shop mẫu
    if (!one("SELECT 1 FROM clients WHERE name = 'Shop Lan Hồ Điệp (mẫu)'")) {
      run(`INSERT INTO clients (name, contact, fee_type, fee_value, vat_percent, note, keyword, created_at) VALUES ('Shop Lan Hồ Điệp (mẫu)', 'Chị Hoa, 0901 234 567', 'percent', 10, 0, 'Phí dịch vụ 10% trên tiền chạy', 'lan hồ điệp,retarget', ?)`, now);
      run(`INSERT INTO clients (name, contact, fee_type, fee_value, vat_percent, note, keyword, created_at) VALUES ('Shop Quà Tặng (mẫu)', 'Anh Nam, 0912 345 678', 'fixed', 2000000, 0, 'Phí cố định 2 triệu/kỳ', 'quà tặng,sản phẩm mới', ?)`, now);
    }
  setSetting('demo', '1');
  autoAssignByKeyword();
  await evaluateAlerts(false);
}
