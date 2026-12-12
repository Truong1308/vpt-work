'use client';
import { useFormStatus } from 'react-dom';

export default function SubmitButton({ children, pending, className = 'btn pri' }: { children: React.ReactNode; pending?: string; className?: string }) {
  const { pending: p } = useFormStatus();
  return <button className={className} type="submit" disabled={p}>{p ? pending || 'Đang xử lý…' : children}</button>;
}
