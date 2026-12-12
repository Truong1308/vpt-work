import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { getSession } from '@/lib/auth';
import { one } from '@/lib/db';
import { decrypt } from '@/lib/crypto';
import { otpauthUrl } from '@/lib/totp';
import { confirmSetup2fa } from '@/app/actions/auth';
import AuthShell from '@/components/AuthShell';

export const dynamic = 'force-dynamic';

export default async function Setup2fa({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const s = await getSession();
  if (!s || s.stage !== 'setup2fa') redirect('/login');
  const u = one<any>('SELECT * FROM users WHERE id = ?', s.user_id);
  const secret = decrypt(u.totp_secret_enc);
  const qr = await QRCode.toDataURL(otpauthUrl(secret, u.username), { margin: 1, width: 400 });
  const { err } = await searchParams;
  return (
    <AuthShell title="Bật xác thực 2 bước" sub="Mở Google Authenticator (hoặc Microsoft Authenticator), quét mã QR rồi nhập mã 6 số." err={err}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="qr" src={qr} alt="Mã QR để thêm vào ứng dụng Authenticator" />
      <p className="note" style={{ textAlign: 'center' }}>Không quét được? Nhập khoá: <code>{secret}</code></p>
      <form action={confirmSetup2fa}>
        <div className="field"><label htmlFor="c">Mã 6 số</label><input id="c" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></div>
        <button className="btn pri" type="submit">Xác nhận</button>
      </form>
    </AuthShell>
  );
}
