import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { verify2fa } from '@/app/actions/auth';
import AuthShell from '@/components/AuthShell';

export const dynamic = 'force-dynamic';

export default async function Login2fa({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const s = await getSession();
  if (!s || s.stage !== 'pending2fa') redirect('/login');
  const { err } = await searchParams;
  return (
    <AuthShell title="Xác thực 2 bước" sub="Nhập mã 6 số trong ứng dụng Authenticator." err={err}>
      <form action={verify2fa}>
        <div className="field"><label htmlFor="c">Mã 6 số</label><input id="c" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} autoFocus required /></div>
        <button className="btn pri" type="submit">Xác nhận</button>
      </form>
    </AuthShell>
  );
}
