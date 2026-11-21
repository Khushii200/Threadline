/**
 * Messages. Before booking, designers and makers talk in a conversation with phone numbers
 * hidden. Once an order starts, its conversation is the Order Thread's chat, kept on record.
 */
import { z } from 'zod';
import type * as T from '@/domain/types';
import type { DB } from '../local/store';
import { actorOf, AppError, newId, notify, nowIso, read, write } from './core';

export interface ConversationVM {
  conversation: T.Conversation;
  otherName: string;
  otherDetail: string;
  last?: T.Message;
  unread: number;
  orderCode?: string;
}

function canSee(d: DB, c: T.Conversation, profileId: T.ID) {
  return c.designerId === profileId || c.makerId === profileId;
}

function vm(d: DB, c: T.Conversation, me: T.ID): ConversationVM {
  const isDesigner = c.designerId === me;
  const msgs = d.messages.filter((m) => m.conversationId === c.id).sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  const maker = d.makerProfiles.find((m) => m.id === c.makerId);
  const designer = d.designerProfiles.find((p) => p.id === c.designerId);
  return {
    conversation: c,
    otherName: isDesigner ? maker?.businessName ?? 'Maker' : designer?.displayName ?? 'Designer',
    otherDetail: isDesigner ? `${maker?.crafts[0] ?? ''} · ${maker?.city ?? ''}` : [designer?.studioName, designer?.city].filter(Boolean).join(', '),
    last: msgs[msgs.length - 1],
    unread: msgs.filter((m) => m.senderProfileId !== me && !m.readAt).length,
    orderCode: c.orderId ? d.orders.find((o) => o.id === c.orderId)?.code : undefined,
  };
}

export async function listConversations(): Promise<ConversationVM[]> {
  return read((d) => {
    const a = actorOf(d);
    return d.conversations
      .filter((c) => canSee(d, c, a.profileId))
      .map((c) => vm(d, c, a.profileId))
      .sort((x, y) => (y.last?.createdAt ?? y.conversation.createdAt).localeCompare(x.last?.createdAt ?? x.conversation.createdAt));
  });
}

export async function getConversation(id: T.ID) {
  return read((d) => {
    const a = actorOf(d);
    const c = d.conversations.find((x) => x.id === id);
    if (!c || !canSee(d, c, a.profileId)) throw new AppError('This conversation is not yours.', 'forbidden');
    return {
      ...vm(d, c, a.profileId),
      me: a.profileId,
      messages: d.messages.filter((m) => m.conversationId === c.id).sort((x, y) => x.createdAt.localeCompare(y.createdAt)),
    };
  });
}

/** Designer starts (or reopens) a pre-booking conversation with a maker. */
export async function startConversation(makerId: T.ID): Promise<T.ID> {
  return write((d) => {
    const a = actorOf(d);
    if (a.kind !== 'designer') throw new AppError('Switch to your designer profile to message a maker.', 'wrong_mode');
    const m = d.makerProfiles.find((x) => x.id === makerId);
    if (!m) throw new AppError('This maker page does not exist any more.', 'not_found');
    if (m.userId === a.userId) throw new AppError('This is your own maker page.', 'forbidden');
    if (m.verificationStatus === 'unclaimed') throw new AppError(`${m.businessName} has not claimed their page yet, so they cannot read messages here.`, 'unclaimed');
    const existing = d.conversations.find((c) => c.designerId === a.profileId && c.makerId === makerId && !c.orderId);
    if (existing) return existing.id;
    const c: T.Conversation = { id: newId('cv'), designerId: a.profileId, makerId, createdAt: nowIso() };
    d.conversations.push(c);
    return c.id;
  });
}

const PHONE = /(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/;

export async function sendMessage(conversationId: T.ID, body: string) {
  const text = z.string().trim().min(1, 'Write a message.').max(2000).parse(body);
  return write((d) => {
    const a = actorOf(d);
    const c = d.conversations.find((x) => x.id === conversationId);
    if (!c || !canSee(d, c, a.profileId)) throw new AppError('This conversation is not yours.', 'forbidden');
    // Phone numbers stay hidden until booking: block sharing one in a pre-booking chat.
    if (!c.orderId && PHONE.test(text)) throw new AppError('Phone numbers stay hidden until you book, so payment protection applies. Remove the number and send again.', 'phone_blocked');
    const m: T.Message = { id: newId('msg'), conversationId: c.id, senderProfileId: a.profileId, senderKind: a.kind === 'ops' ? 'threadline' : a.kind, body: text, attachments: [], createdAt: nowIso() };
    d.messages.push(m);
    c.lastMessageAt = m.createdAt;
    const to = c.designerId === a.profileId ? c.makerId : c.designerId;
    notify(d, { recipientProfileId: to, event: 'message', title: 'New message', body: text.slice(0, 120), deepLink: `/chat/${c.id}`, needsAction: false });
    return m;
  });
}

export async function markConversationRead(id: T.ID) {
  return write((d) => {
    const a = actorOf(d);
    const now = nowIso();
    d.messages.forEach((m) => { if (m.conversationId === id && m.senderProfileId !== a.profileId && !m.readAt) m.readAt = now; });
  });
}
