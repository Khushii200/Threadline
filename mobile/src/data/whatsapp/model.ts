/**
 * WhatsApp message model for the maker channel. Messages are built within the limits of the
 * WhatsApp Business Cloud API, so the same conversation can be sent through it unchanged
 * once a WhatsApp Business number is connected (see toCloudApi).
 */
import type { WaButton, WaMessage, WaRow } from '@/domain/types';

export const LIMITS = { buttons: 3, buttonTitle: 20, rows: 10, rowTitle: 24, rowDescription: 72, listButton: 20, interactiveBody: 1024, textBody: 4096 } as const;

/** A message the bot or a notification wants to send (ids and times are added when stored). */
export type Out = Pick<WaMessage, 'text'> & Partial<Pick<WaMessage, 'images' | 'buttons' | 'list' | 'template'>>;

const clamp = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);

export const btn = (id: string, title: string): WaButton => ({ id, title: clamp(title, LIMITS.buttonTitle) });
export const row = (id: string, title: string, description?: string): WaRow => ({ id, title: clamp(title, LIMITS.rowTitle), description: description ? clamp(description, LIMITS.rowDescription) : undefined });

export const text = (t: string, extra: Partial<Out> = {}): Out => ({ text: t, ...extra });

/**
 * Options become reply buttons when there are 3 or fewer, otherwise a list. WhatsApp allows
 * no more than 3 buttons, and a list holds at most 10 rows.
 */
export function choices(t: string, options: { id: string; title: string; description?: string }[], listButton = 'Choose', template?: string): Out {
  if (!options.length) return { text: t, template };
  if (options.length <= LIMITS.buttons && options.every((o) => !o.description && o.title.length <= LIMITS.buttonTitle)) {
    return { text: t, buttons: options.map((o) => btn(o.id, o.title)), template };
  }
  return { text: t, list: { button: clamp(listButton, LIMITS.listButton), rows: options.slice(0, LIMITS.rows).map((o) => row(o.id, o.title, o.description)) }, template };
}

/** Problems with a message under WhatsApp's rules (empty when it can be sent as is). */
export function limitProblems(m: Out): string[] {
  const p: string[] = [];
  const interactive = !!(m.buttons?.length || m.list);
  if (m.text.length > (interactive ? LIMITS.interactiveBody : LIMITS.textBody)) p.push('body too long');
  if (m.buttons && m.buttons.length > LIMITS.buttons) p.push('too many buttons');
  m.buttons?.forEach((b) => { if (b.title.length > LIMITS.buttonTitle) p.push(`button "${b.title}" too long`); });
  if (m.buttons && new Set(m.buttons.map((b) => b.id)).size !== m.buttons.length) p.push('duplicate button ids');
  if (m.list) {
    if (m.list.rows.length > LIMITS.rows) p.push('too many rows');
    if (!m.list.rows.length) p.push('empty list');
    m.list.rows.forEach((r) => { if (r.title.length > LIMITS.rowTitle) p.push(`row "${r.title}" too long`); });
  }
  if (m.buttons && m.list) p.push('buttons and list together');
  return p;
}

/** The WhatsApp Cloud API request body(ies) for one message (images go first, one per request). */
export function toCloudApi(m: Out, to: string): Record<string, unknown>[] {
  const base = { messaging_product: 'whatsapp', recipient_type: 'individual', to };
  const media = (m.images ?? []).map((link) => ({ ...base, type: 'image', image: { link } }));
  if (m.buttons?.length) {
    return [...media, { ...base, type: 'interactive', interactive: { type: 'button', body: { text: m.text }, action: { buttons: m.buttons.map((b) => ({ type: 'reply', reply: { id: b.id, title: b.title } })) } } }];
  }
  if (m.list) {
    return [...media, { ...base, type: 'interactive', interactive: { type: 'list', body: { text: m.text }, action: { button: m.list.button, sections: [{ title: 'Options', rows: m.list.rows }] } } }];
  }
  return [...media, { ...base, type: 'text', text: { body: m.text, preview_url: true } }];
}
