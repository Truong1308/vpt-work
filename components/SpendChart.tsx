'use client';
import { useEffect, useRef, useState } from 'react';

type Props = { dates: string[]; series: { name: string; color: string; values: number[] }[] };

export default function SpendChart({ dates, series }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w: W, h: H } = size;
  const totals = dates.map((_, i) => series.reduce((s, x) => s + (x.values[i] || 0), 0));
  const rawMax = Math.max(1, ...totals);
  const mag = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => rawMax / k <= 5) || mag * 10;
  const max = Math.ceil(rawMax / step) * step;
  const L = 52, R = 6, T = 10, B = 26;
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const bw = W ? (W - L - R) / dates.length : 0;
  const fmt = (v: number) => (v >= 1e6 ? (v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tr' : v >= 1e3 ? Math.round(v / 1e3) + 'k' : String(v));
  const every = W < 520 ? 10 : 5;
  return (
    <>
      <div className="legend">{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>
      <div className="fig" ref={box}>
        {W > 0 && (
          <svg width={W} height={H} role="img" aria-label="Chi tiêu theo ngày">
            {Array.from({ length: Math.round(max / step) + 1 }, (_, k) => k * step).map((t) => (
              <g key={t}>
                <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray="3 3" />
                <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--mute)">{fmt(t)}</text>
              </g>
            ))}
            {dates.map((d, i) => {
              let acc = 0;
              return (
                <g key={d}>
                  {series.map((s) => {
                    const v = s.values[i] || 0; if (!v) return null;
                    const r = <rect key={s.name} x={L + i * bw + bw * 0.18} width={Math.max(bw * 0.64, 1)} y={y(acc + v)} height={y(acc) - y(acc + v)} fill={s.color}><title>{`${d.slice(8)}/${d.slice(5, 7)} · ${s.name}: ${v.toLocaleString('vi-VN')}`}</title></rect>;
                    acc += v; return r;
                  })}
                  {(i % every === 0 || i === dates.length - 1) && <text x={L + i * bw + bw / 2} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--mute)">{`${Number(d.slice(8))}/${Number(d.slice(5, 7))}`}</text>}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </>
  );
}
