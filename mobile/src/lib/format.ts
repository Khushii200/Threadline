/** Dates as 12 Nov 2026 (Design System §12: Indian formats). */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(iso?: string, withYear = true): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
}

export function relativeTime(iso: string, now = new Date()): string {
  const diff = (now.getTime() - new Date(iso).getTime()) / 1000;
  const future = diff < 0;
  const s = Math.abs(diff);
  const fmt = (n: number, u: string) => (future ? `in ${n} ${u}${n === 1 ? '' : 's'}` : `${n} ${u}${n === 1 ? '' : 's'} ago`);
  if (s < 60) return future ? 'in a moment' : 'just now';
  if (s < 3600) return fmt(Math.round(s / 60), 'min');
  if (s < 86400) return fmt(Math.round(s / 3600), 'hour');
  if (s < 86400 * 7) return fmt(Math.round(s / 86400), 'day');
  return formatDate(iso, new Date(iso).getFullYear() !== now.getFullYear());
}

/** "17 h" / "2 days" remaining until a deadline. */
export function timeLeft(iso: string, now = new Date()): string {
  const h = Math.max(0, Math.round((new Date(iso).getTime() - now.getTime()) / 3600000));
  return h < 48 ? `${h} h` : `${Math.round(h / 24)} days`;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
