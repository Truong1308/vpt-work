import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { one, run } from './db';
import { randomToken, sha256 } from './crypto';

const COOKIE = 'fbac_sid';
const MAX_AGE = 12 * 3600; // 12 giờ tối đa
const idleMs = () => Number(process.env.IDLE_LOCK_MINUTES || 10) * 60_000;

export type Stage = 'full' | 'pending2fa' | 'setup2fa';
export type Session = { user_id: number; stage: Stage; username: string };

export function hasUser(): boolean {
  return !!one('SELECT id FROM users LIMIT 1');
}

export async function createSession(userId: number, stage: Stage) {
  const token = randomToken();
  const now = Date.now();
  run('INSERT INTO sessions (token_hash, user_id, stage, created_at, last_seen, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
    sha256(token), userId, stage, now, now, now + MAX_AGE * 1000);
  run('DELETE FROM sessions WHERE expires_at < ?', now);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.COOKIE_SECURE !== 'false',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export async function setStage(stage: Stage) {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) run('UPDATE sessions SET stage = ?, last_seen = ? WHERE token_hash = ?', stage, Date.now(), sha256(t));
}

export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) run('DELETE FROM sessions WHERE token_hash = ?', sha256(t));
  jar.delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (!t) return null;
  const h = sha256(t);
  const s = one<any>('SELECT s.*, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE token_hash = ?', h);
  const now = Date.now();
  if (!s) return null;
  if (s.expires_at < now || (s.stage === 'full' && now - s.last_seen > idleMs())) {
    run('DELETE FROM sessions WHERE token_hash = ?', h);
    return null;
  }
  run('UPDATE sessions SET last_seen = ? WHERE token_hash = ?', now, h);
  return { user_id: s.user_id, stage: s.stage, username: s.username };
}

/** Dùng ở mọi trang và mọi server action cần đăng nhập */
export async function requireUser(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect(hasUser() ? '/login' : '/setup');
  if (s.stage === 'pending2fa') redirect('/login/2fa');
  if (s.stage === 'setup2fa') redirect('/setup/2fa');
  return s;
}

export async function audit(action: string) {
  let ip = '', ua = '';
  try {
    const h = await headers();
    ip = (h.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
    ua = (h.get('user-agent') || '').slice(0, 200);
  } catch {}
  run('INSERT INTO audit_logs (action, ip, user_agent, created_at) VALUES (?, ?, ?, ?)', action, ip, ua, Date.now());
}
