/** Absolute link to a page of this web app, for sharing outside it (e.g. in a WhatsApp message). */
export function publicUrl(path: string): string {
  const loc = (globalThis as { location?: { origin?: string } }).location;
  const origin = loc?.origin && loc.origin.startsWith('http') ? loc.origin : 'https://khushii200.github.io';
  const base = process.env.EXPO_PUBLIC_BASE_URL ?? (origin.includes('github.io') ? '/Threadline' : '');
  return `${origin}${base}${path}`;
}
