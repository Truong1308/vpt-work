'use server';
import { redirect } from 'next/navigation';
import { one, run } from '@/lib/db';
import { decrypt, encrypt, hashPassword, verifyPassword } from '@/lib/crypto';
import { newSecret, verifyTotp } from '@/lib/totp';
import { audit, createSession, destroySession, getSession, hasUser, setStage } from '@/lib/auth';

const back = (path: string, err: string) => redirect(`${path}?err=${encodeURIComponent(err)}`);

export async function setupAccount(fd: FormData) {
  if (hasUser()) redirect('/login');
  const username = String(fd.get('username') || '').trim();
  const pw = String(fd.get('password') || '');
  const pw2 = String(fd.get('password2') || '');
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) back('/setup', 'Tên đăng nhập 3 đến 32 ký tự, chỉ chữ, số, dấu chấm, gạch.');
  if (pw.length < 10) back('/setup', 'Mật khẩu cần ít nhất 10 ký tự.');
  if (pw !== pw2) back('/setup', 'Hai mật khẩu không khớp.');
  const r = run('INSERT INTO users (username, password_hash, totp_secret_enc, created_at) VALUES (?, ?, ?, ?)',
    username, hashPassword(pw), encrypt(newSecret()), Date.now());
  await createSession(Number(r.lastInsertRowid), 'setup2fa');
  await audit('Tạo tài khoản quản trị');
  redirect('/setup/2fa');
}

export async function confirmSetup2fa(fd: FormData) {
  const s = await getSession();
  if (!s || s.stage !== 'setup2fa') redirect('/login');
  const u = one<any>('SELECT * FROM users WHERE id = ?', s.user_id);
  if (!verifyTotp(decrypt(u.totp_secret_enc), String(fd.get('code') || ''))) back('/setup/2fa', 'Mã không đúng. Kiểm tra giờ trên điện thoại và thử lại.');
  run('UPDATE users SET totp_enabled = 1 WHERE id = ?', u.id);
  await setStage('full');
  await audit('Bật 2FA');
  redirect('/');
}

export async function login(fd: FormData) {
  const username = String(fd.get('username') || '').trim();
  const pw = String(fd.get('password') || '');
  const u = one<any>('SELECT * FROM users WHERE username = ?', username);
  const now = Date.now();
  if (u && u.locked_until > now) back('/login', `Tạm khoá do sai nhiều lần. Thử lại sau ${Math.ceil((u.locked_until - now) / 60000)} phút.`);
  if (!u || !verifyPassword(pw, u.password_hash)) {
    if (u) {
      const n = u.failed_attempts + 1;
      run('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?', n >= 5 ? 0 : n, n >= 5 ? now + 15 * 60_000 : 0, u.id);
    }
    await audit(`Đăng nhập thất bại (${username.slice(0, 32)})`);
    back('/login', 'Sai tên đăng nhập hoặc mật khẩu.');
  }
  await createSession(u.id, u.totp_enabled ? 'pending2fa' : 'setup2fa');
  redirect(u.totp_enabled ? '/login/2fa' : '/setup/2fa');
}

export async function verify2fa(fd: FormData) {
  const s = await getSession();
  if (!s || s.stage !== 'pending2fa') redirect('/login');
  const u = one<any>('SELECT * FROM users WHERE id = ?', s.user_id);
  const now = Date.now();
  if (u.locked_until > now) { await destroySession(); back('/login', 'Tạm khoá do sai nhiều lần.'); }
  if (!verifyTotp(decrypt(u.totp_secret_enc), String(fd.get('code') || ''))) {
    const n = u.failed_attempts + 1;
    run('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?', n >= 5 ? 0 : n, n >= 5 ? now + 15 * 60_000 : 0, u.id);
    await audit('Sai mã 2FA');
    if (n >= 5) { await destroySession(); back('/login', 'Sai quá 5 lần, tạm khoá 15 phút.'); }
    back('/login/2fa', 'Mã không đúng.');
  }
  run('UPDATE users SET failed_attempts = 0 WHERE id = ?', u.id);
  await setStage('full');
  await audit('Đăng nhập thành công');
  redirect('/');
}

export async function logout() {
  await destroySession();
  redirect('/login');
}
