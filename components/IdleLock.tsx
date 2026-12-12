'use client';
import { useEffect } from 'react';

/** Tự đăng xuất khi không thao tác trong N phút (máy chủ cũng tự huỷ phiên) */
export default function IdleLock({ minutes }: { minutes: number }) {
  useEffect(() => {
    let t: any;
    const reset = () => { clearTimeout(t); t = setTimeout(() => { window.location.href = '/logout'; }, minutes * 60_000); };
    const ev = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    ev.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, reset)); };
  }, [minutes]);
  return null;
}
