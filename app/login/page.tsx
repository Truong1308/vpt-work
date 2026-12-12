import { redirect } from 'next/navigation';
import { hasUser } from '@/lib/auth';
import { login } from '@/app/actions/auth';
import AuthShell from '@/components/AuthShell';

export const dynamic = 'force-dynamic';

export default async function Login({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  if (!hasUser()) redirect('/setup');
  const { err } = await searchParams;
  return (
    <AuthShell title="Đăng nhập" sub="VPT Work" err={err}>
      <form action={login}>
        <div className="field"><label htmlFor="u">Tên đăng nhập</label><input id="u" name="username" autoComplete="username" required /></div>
        <div className="field"><label htmlFor="p">Mật khẩu</label><input id="p" name="password" type="password" autoComplete="current-password" required /></div>
        <button className="btn pri" type="submit">Đăng nhập</button>
      </form>
    </AuthShell>
  );
}
