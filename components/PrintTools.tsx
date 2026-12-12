'use client';
import { useState } from 'react';
export default function PrintTools({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <>
      <button className="btn pri" type="button" onClick={() => window.print()}>In / Lưu PDF</button>
      <button className="btn" type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 2000); } catch {} }}>{ok ? 'Đã chép' : 'Chép nội dung gửi Zalo'}</button>
    </>
  );
}
