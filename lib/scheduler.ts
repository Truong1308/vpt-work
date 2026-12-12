import { getSetting } from './db';
import { syncAll } from './sync';

const g = globalThis as any;

export function startScheduler() {
  if (g.__fbTimer) return;
  const min = Math.max(5, Number(process.env.SYNC_INTERVAL_MINUTES || 30));
  g.__fbTimer = setInterval(async () => {
    if (!getSetting('meta_token')) return;
    try { await syncAll(); } catch (e: any) { console.error('[sync]', e?.message || e); }
  }, min * 60_000);
  console.log(`[sync] Tự đồng bộ mỗi ${min} phút`);
}
