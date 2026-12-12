'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const I: Record<string, string> = {
  home: 'M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  fb: 'M3 11v2l13 6V5zM16 8a4 4 0 0 1 0 8M6 13v5h3',
  dot: 'M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4',
};
const FB: [string, string][] = [
  ['/fb-ads', 'Tổng quan'], ['/fb-ads/accounts', 'Tài khoản quảng cáo'], ['/fb-ads/campaigns', 'Chiến dịch'],
  ['/fb-ads/clients', 'Shop'], ['/fb-ads/invoices', 'Hoá đơn'], ['/fb-ads/alerts', 'Quy tắc cảnh báo'],
];

export default function Nav() {
  const p = usePathname();
  const item = (href: string, label: string, icon: string, on: boolean, sub = false) => (
    <Link key={href} href={href} className={(on ? 'on' : '') + (sub ? ' subnav' : '')} aria-current={on ? 'page' : undefined}>
      <svg viewBox="0 0 24 24"><path d={I[icon]} /></svg>{label}
    </Link>
  );
  const inFb = p.startsWith('/fb-ads');
  return (
    <>
      {item('/', 'Trang chủ', 'home', p === '/')}
      <div className="navgroup">Công việc</div>
      {item('/fb-ads', 'FB Ads Control', 'fb', inFb && p === '/fb-ads')}
      {inFb && FB.slice(1).map(([h, l]) => item(h, l, 'dot', p.startsWith(h), true))}
      <div className="navgroup">Hệ thống</div>
      {item('/settings', 'Cài đặt', 'settings', p.startsWith('/settings'))}
    </>
  );
}
