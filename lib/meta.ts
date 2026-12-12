import crypto from 'node:crypto';

const BASE = 'https://graph.facebook.com';
const ver = () => process.env.META_API_VERSION || 'v25.0';

function proof(token: string) {
  const s = process.env.META_APP_SECRET;
  return s ? { appsecret_proof: crypto.createHmac('sha256', s).update(token).digest('hex') } : {};
}

async function call(url: string) {
  const r = await fetch(url, { cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = j.error || {};
    throw new Error(`Meta API lỗi${e.code ? ' ' + e.code : ''}: ${e.message || r.statusText}`);
  }
  return j;
}

/** GET một đối tượng */
export async function metaGet(path: string, params: Record<string, string>, token: string) {
  const q = new URLSearchParams({ ...params, ...proof(token), access_token: token });
  return call(`${BASE}/${ver()}/${path}?${q}`);
}

/** GET danh sách, tự đi qua các trang */
export async function metaList(path: string, params: Record<string, string>, token: string, maxPages = 50): Promise<any[]> {
  const q = new URLSearchParams({ limit: '200', ...params, ...proof(token), access_token: token });
  let url: string | null = `${BASE}/${ver()}/${path}?${q}`;
  const out: any[] = [];
  for (let i = 0; url && i < maxPages; i++) {
    const j = await call(url);
    out.push(...(j.data || []));
    url = j.paging?.next || null;
  }
  return out;
}

/** Số "kết quả": ưu tiên lượt mua, rồi cuộc trò chuyện tin nhắn, rồi khách hàng tiềm năng */
const RESULT_TYPES = ['purchase', 'omni_purchase', 'onsite_conversion.messaging_conversation_started_7d', 'lead', 'onsite_conversion.lead_grouped'];
export function pickResults(actions: any[] | undefined): number {
  if (!actions) return 0;
  for (const t of RESULT_TYPES) {
    const a = actions.find((x) => x.action_type === t);
    if (a) return Number(a.value) || 0;
  }
  return 0;
}
export function pickMessages(actions: any[] | undefined): number {
  const a = actions?.find((x) => x.action_type === 'onsite_conversion.messaging_conversation_started_7d');
  return a ? Number(a.value) || 0 : 0;
}
export function pickPurchaseValue(values: any[] | undefined): number {
  if (!values) return 0;
  const a = values.find((x) => x.action_type === 'purchase') || values.find((x) => x.action_type === 'omni_purchase');
  return a ? Number(a.value) || 0 : 0;
}
