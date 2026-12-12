'use client';
export default function CheckAll({ name, label = 'Chọn tất cả / bỏ chọn' }: { name: string; label?: string }) {
  return (
    <button type="button" className="btn sm" onClick={(e) => {
      const form = (e.currentTarget as HTMLButtonElement).form!;
      const boxes = Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`));
      const allOn = boxes.every((b) => b.checked);
      boxes.forEach((b) => (b.checked = !allOn));
    }}>{label}</button>
  );
}
