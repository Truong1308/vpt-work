import { all, autoAssignByKeyword, getSetting, run, setSetting, tx } from './db';
import { decrypt } from './crypto';
import { metaList, pickMessages, pickPurchaseValue, pickResults } from './meta';
import { fromMinor } from './format';
import { evaluateAlerts } from './alerts';

const g = globalThis as any;

export async function syncAll(): Promise<{ accounts: number; campaigns: number }> {
  if (g.__fbSyncing) throw new Error('Đang đồng bộ, vui lòng đợi');
  g.__fbSyncing = true;
  try {
    const enc = getSetting('meta_token');
    if (!enc) throw new Error('Chưa kết nối Meta. Vào Cài đặt để dán token.');
    const token = decrypt(enc);

    const accounts = await metaList('me/adaccounts', {
      fields: 'id,name,account_status,disable_reason,currency,amount_spent,spend_cap,balance',
    }, token);

    // Dữ liệu thật thay thế dữ liệu mẫu
    clearDemo();

    const now = Date.now();
    tx(() => {
      for (const a of accounts) {
        const cur = a.currency || 'VND';
        run(`INSERT INTO ad_accounts (id, name, status, disable_reason, currency, amount_spent, spend_cap, balance, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET name=excluded.name, status=excluded.status, disable_reason=excluded.disable_reason,
               currency=excluded.currency, amount_spent=excluded.amount_spent, spend_cap=excluded.spend_cap,
               balance=excluded.balance, updated_at=excluded.updated_at`,
          a.id, a.name, a.account_status, a.disable_reason ?? 0, cur,
          fromMinor(a.amount_spent, cur), fromMinor(a.spend_cap, cur), fromMinor(a.balance, cur), now);
      }
    });

    const tracked = all<{ id: string; currency: string }>('SELECT id, currency FROM ad_accounts WHERE tracked = 1');
    let nCamp = 0;
    for (const acc of tracked) {
      const cur = acc.currency || 'VND';
      const camps = await metaList(`${acc.id}/campaigns`, {
        fields: 'id,name,objective,status,effective_status,daily_budget',
      }, token);
      const insFields = 'campaign_id,spend,reach,impressions,actions,action_values,date_start';
      const ins = [
        ...(await metaList(`${acc.id}/insights`, { level: 'campaign', date_preset: 'last_90d', time_increment: '1', fields: insFields }, token)),
        ...(await metaList(`${acc.id}/insights`, { level: 'campaign', date_preset: 'today', time_increment: '1', fields: insFields }, token)),
      ];
      const adsetFields = 'adset_id,adset_name,campaign_id,spend,actions,date_start';
      const adsets = [
        ...(await metaList(`${acc.id}/insights`, { level: 'adset', date_preset: 'last_90d', time_increment: '1', fields: adsetFields }, token)),
        ...(await metaList(`${acc.id}/insights`, { level: 'adset', date_preset: 'today', time_increment: '1', fields: adsetFields }, token)),
      ];
      const bad = await metaList(`${acc.id}/ads`, {
        fields: 'id,name,campaign_id',
        effective_status: JSON.stringify(['DISAPPROVED']),
      }, token);

      tx(() => {
        for (const c of camps) {
          run(`INSERT INTO campaigns (id, account_id, name, objective, status, effective_status, daily_budget, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET name=excluded.name, objective=excluded.objective, status=excluded.status,
                 effective_status=excluded.effective_status, daily_budget=excluded.daily_budget, updated_at=excluded.updated_at`,
            c.id, acc.id, c.name, c.objective, c.status, c.effective_status, c.daily_budget ? fromMinor(c.daily_budget, cur) : null, now);
        }
        for (const r of ins) {
          // spend trong insights là số tiền thật (không phải đơn vị nhỏ nhất)
          run(`INSERT INTO insights_daily (campaign_id, account_id, date, spend, results, purchase_value, reach, impressions, messages)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(campaign_id, date) DO UPDATE SET spend=excluded.spend, results=excluded.results, purchase_value=excluded.purchase_value,
                 reach=excluded.reach, impressions=excluded.impressions, messages=excluded.messages`,
            r.campaign_id, acc.id, r.date_start, Number(r.spend) || 0, pickResults(r.actions), pickPurchaseValue(r.action_values),
            Number(r.reach) || 0, Number(r.impressions) || 0, pickMessages(r.actions));
        }
        for (const r of adsets) {
          run(`INSERT INTO adset_daily (adset_id, adset_name, campaign_id, account_id, date, spend, results)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(adset_id, date) DO UPDATE SET adset_name=excluded.adset_name, spend=excluded.spend, results=excluded.results`,
            r.adset_id, r.adset_name, r.campaign_id, acc.id, r.date_start, Number(r.spend) || 0, pickResults(r.actions));
        }
        run('DELETE FROM disapproved_ads WHERE account_id = ?', acc.id);
        for (const a of bad) run('INSERT OR REPLACE INTO disapproved_ads (id, account_id, campaign_id, name, updated_at) VALUES (?, ?, ?, ?, ?)', a.id, acc.id, a.campaign_id, a.name, now);
      });
      nCamp += camps.length;
    }
    autoAssignByKeyword();
    setSetting('last_sync_at', String(Date.now()));
    setSetting('last_sync_error', null);
    await evaluateAlerts(true);
    try { const { pushAllShops } = await import('./gsheets'); await pushAllShops(); } catch (e) { console.error('[sheets]', e); }
    return { accounts: accounts.length, campaigns: nCamp };
  } catch (e: any) {
    setSetting('last_sync_error', String(e?.message || e).slice(0, 500));
    throw e;
  } finally {
    g.__fbSyncing = false;
  }
}

export function clearDemo() {
  tx(() => {
    run("DELETE FROM insights_daily WHERE account_id LIKE 'act_demo%'");
    run("DELETE FROM adset_daily WHERE account_id LIKE 'act_demo%'");
    run("DELETE FROM campaigns WHERE account_id LIKE 'act_demo%'");
    run("DELETE FROM disapproved_ads WHERE account_id LIKE 'act_demo%'");
    run("DELETE FROM ad_accounts WHERE id LIKE 'act_demo%'");
    run("DELETE FROM clients WHERE name LIKE '%(mẫu)' AND id NOT IN (SELECT client_id FROM invoices)");
  });
  setSetting('demo', null);
}
