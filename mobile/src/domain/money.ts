import type { Paise } from './types';

export const rupees = (r: number): Paise => Math.round(r * 100);
export const toRupees = (p: Paise): number => p / 100;

/** Indian digit grouping: 1,20,000 (not 120,000). Implemented by hand — Hermes Intl is partial. */
export function groupIndian(n: number): string {
  const neg = n < 0;
  const s = Math.floor(Math.abs(n)).toString();
  if (s.length <= 3) return (neg ? '-' : '') + s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return (neg ? '-' : '') + rest + ',' + last3;
}

/** ₹1,20,000 — paise shown only when non-zero or when `withPaise`. */
export function formatINR(p: Paise, opts: { withPaise?: boolean; compact?: boolean } = {}): string {
  const r = p / 100;
  if (opts.compact) {
    if (Math.abs(r) >= 1e7) return `₹${trim(r / 1e7)} Cr`;
    if (Math.abs(r) >= 1e5) return `₹${trim(r / 1e5)} L`;
  }
  const whole = groupIndian(Math.trunc(r));
  const frac = Math.round(Math.abs(r - Math.trunc(r)) * 100);
  if (opts.withPaise || frac !== 0) return `₹${whole}.${String(frac).padStart(2, '0')}`;
  return `₹${whole}`;
}
const trim = (n: number) => (Math.round(n * 10) / 10).toString();

export const pctOf = (amount: Paise, pct: number): Paise => Math.round((amount * pct) / 100);

/** Split an amount into parts by percentage, giving any rounding remainder to the last part. */
export function splitByPct(amount: Paise, pcts: number[]): Paise[] {
  const parts = pcts.map((p) => Math.floor((amount * p) / 100));
  const used = parts.reduce((a, b) => a + b, 0);
  parts[parts.length - 1] += amount - used;
  return parts;
}
