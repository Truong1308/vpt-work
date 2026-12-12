import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'VPT Work', robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
