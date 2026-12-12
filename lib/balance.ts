/**
 * Cân đối số liệu hoá đơn giữa 3 cấp: nhóm quảng cáo, chiến dịch, theo ngày.
 * Mọi phép tính làm trên số nguyên (đơn vị nhỏ nhất: đồng với VND, cent với USD).
 */

/** Chia `amount` theo tỉ lệ `weights`, kết quả là số nguyên có tổng đúng bằng amount (phương pháp phần dư lớn nhất) */
export function splitProportional(amount: number, weights: number[]): number[] {
  const n = weights.length;
  if (!n) return [];
  const w = weights.map((x) => Math.max(0, x));
  const W = w.reduce((a, b) => a + b, 0);
  if (W <= 0) return splitEven(amount, n);
  const raw = w.map((x) => (amount * x) / W);
  const out = raw.map((x) => Math.trunc(x));
  let rest = amount - out.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [Math.abs(x - Math.trunc(x)), i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  const step = Math.sign(rest);
  for (let k = 0; rest !== 0; k = (k + 1) % n) { out[order[k]] += step; rest -= step; }
  return out;
}

/** Chia đều `amount` thành n phần nguyên, phần dư dồn cho các phần đầu */
export function splitEven(amount: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.trunc(amount / n);
  const out = Array(n).fill(base);
  let rest = amount - base * n;
  const step = Math.sign(rest);
  for (let k = 0; rest !== 0; k++) { out[k % n] += step; rest -= step; }
  return out;
}

/**
 * Cộng `delta` vào các giá trị (chia đều hoặc theo tỉ lệ), không để giá trị nào âm.
 * Phần không trừ được ở ô đã về 0 sẽ chia tiếp cho các ô còn lại.
 */
export function applyDelta(values: number[], delta: number, mode: 'even' | 'proportional'): number[] {
  const out = values.slice();
  let remaining = delta;
  for (let guard = 0; remaining !== 0 && guard < 100; guard++) {
    const idx = out.map((v, i) => i).filter((i) => remaining > 0 || out[i] > 0);
    if (!idx.length) break;
    const parts = mode === 'even' ? splitEven(remaining, idx.length) : splitProportional(remaining, idx.map((i) => out[i]));
    remaining = 0;
    idx.forEach((i, k) => {
      const nv = out[i] + parts[k];
      if (nv < 0) { remaining += nv; out[i] = 0; } else out[i] = nv;
    });
  }
  return out;
}

export type BItem = { spend: number; oldSpend: number; adsets: { spend: number; oldSpend: number }[] };

/**
 * Quy tắc:
 * 1. Sửa nhóm quảng cáo: tiền chiến dịch = tổng các nhóm.
 *    Sửa tiền chiến dịch (không sửa nhóm): phần chênh lệch chia cho các nhóm theo tỉ lệ chi tiêu.
 * 2. Nếu tổng tiền các dòng thay đổi: phần chênh lệch chia đều cho các ngày (sau khi áp dụng ngày bạn tự sửa).
 * 3. Nếu chỉ sửa theo ngày: phần chênh lệch chia cho các chiến dịch theo tỉ lệ chi tiêu, rồi xuống các nhóm.
 */
export function balance(items: BItem[], days: number[], oldDays: number[], forceItemsChanged = false) {
  // Bước 1: nhóm <-> chiến dịch
  for (const it of items) {
    if (!it.adsets.length) continue;
    const adsetChanged = it.adsets.some((a) => a.spend !== a.oldSpend);
    if (adsetChanged) it.spend = it.adsets.reduce((s, a) => s + a.spend, 0);
    else {
      const sum = it.adsets.reduce((s, a) => s + a.spend, 0);
      if (it.spend !== sum) {
        const nv = applyDelta(it.adsets.map((a) => a.spend), it.spend - sum, 'proportional');
        it.adsets.forEach((a, k) => (a.spend = nv[k]));
      }
    }
  }
  const itemsTotal = items.reduce((s, x) => s + x.spend, 0);
  const oldItemsTotal = items.reduce((s, x) => s + x.oldSpend, 0);
  const daysChanged = days.some((v, k) => v !== oldDays[k]);
  const itemsChanged = forceItemsChanged || items.some((x) => x.spend !== x.oldSpend) || itemsTotal !== oldItemsTotal;

  // Bước 3: chỉ sửa ngày -> đẩy chênh lệch lên chiến dịch và nhóm
  if (daysChanged && !itemsChanged) {
    const delta = days.reduce((a, b) => a + b, 0) - itemsTotal;
    if (delta !== 0 && items.length) {
      const nv = applyDelta(items.map((x) => x.spend), delta, 'proportional');
      items.forEach((it, k) => {
        const d = nv[k] - it.spend;
        it.spend = nv[k];
        if (d && it.adsets.length) {
          const av = applyDelta(it.adsets.map((a) => a.spend), d, 'proportional');
          it.adsets.forEach((a, j) => (a.spend = av[j]));
        }
      });
    }
  }
  // Bước 2: các ngày luôn cộng lại bằng tổng các dòng
  const target = items.reduce((s, x) => s + x.spend, 0);
  const residual = target - days.reduce((a, b) => a + b, 0);
  const finalDays = residual ? applyDelta(days, residual, 'even') : days.slice();
  return { items, days: finalDays };
}
