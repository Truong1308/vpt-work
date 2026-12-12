import { getSetting } from './db';
import { decrypt } from './crypto';

export async function sendTelegram(text: string): Promise<void> {
  const enc = getSetting('telegram_token');
  const chat = getSetting('telegram_chat_id');
  if (!enc || !chat) return;
  const token = decrypt(enc);
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error('Telegram lỗi: ' + (j.description || r.statusText));
  }
}
