import { redirect } from 'next/navigation';
import { hasUser } from '@/lib/auth';
import { setupAccount } from '@/app/actions/auth';
import AuthShell from '@/components/AuthShell';

export const dynamic = 'force-dynamic';

export default async function Setup({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  if (hasUser()) redirect('/login');
  const { err } = await searchParams;
  return (
    <AuthShell title="Tạo tài khoản quản trị" sub="Chỉ làm một lần. Sau bước này sẽ bật xác thực 2 bước." err={err}>
      <form action={setupAccount}>
        <div className="field"><label htmlFor="u">Tên đăng nhập</label><input id="u" name="username" autoComplete="username" required /></div>
        <div className="field"><label htmlFor="p">Mật khẩu (ít nhất 10 ký tự)</label><input id="p" name="password" type="password" autoComplete="new-password" minLength={10} required /></div>
        <div className="field"><label htmlFor="p2">Nhập lại mật khẩu</label><input id="p2" name="password2" type="password" autoComplete="new-password" required /></div>
        <button className="btn pri" type="submit">Tiếp tục</button>
      </form>
    </AuthShell>
  );
}
