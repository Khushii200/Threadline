/**
 * Briefs, matching, quotes, booking and the Order Thread.
 * Each command is a transaction `(d, actor, ...) => result` so the designer app, the maker app
 * (Phase 4) and the local-demo "act as maker" panel all run exactly the same rules.
 */
import { z } from 'zod';
import { budgetCheck, type PricePoint } from '@/domain/budgetCheck';
import { chooseFeeRule, computeFees, releaseSchedule } from '@/domain/fees';
import { assertCanMove, balances, cancellationRefund, inspectionHours, partAcceptance } from '@/domain/ledger';
import { matchMakers } from '@/domain/matching';
import { formatINR, rupees } from '@/domain/money';
import { availableEvents, nextStatus, statusMeta, timelineState, type Actor as MachineActor, type OrderEvent, type OrderStatus } from '@/domain/orderMachine';
import { isComplete, quoteFlags, quoteTotals, STANDARD_INCLUSIONS } from '@/domain/quotes';
import { buildNetwork } from '@/domain/trust';
import type * as T from '@/domain/types';
import { backendMode } from '../backend';
import type { DB } from '../local/store';
import { actorOf, AppError, audit, newId, notify, nowIso, read, write, type Actor } from './core';

const DAY = 86400000;

// ── Helpers ────────────────────────────────────────────────────────────────
function designerOf(d: DB, a: Actor) {
  if (a.kind !== 'designer') throw new AppError('Switch to your designer profile to do this.', 'wrong_mode');
  return d.designerProfiles.find((x) => x.id === a.profileId)!;
}
function makerOf(d: DB, a: Actor) {
  if (a.kind !== 'maker') throw new AppError('Switch to your maker profile to do this.', 'wrong_mode');
  return d.makerProfiles.find((x) => x.id === a.profileId)!;
}
function ownBrief(d: DB, a: Actor, id: T.ID) {
  const b = d.briefs.find((x) => x.id === id);
  if (!b || b.designerId !== a.profileId) throw new AppError('This brief is not yours.', 'forbidden');
  return b;
}
function orderFor(d: DB, a: Actor, id: T.ID) {
  const o = d.orders.find((x) => x.id === id);
  if (!o) throw new AppError('This order no longer exists.', 'not_found');
  if (a.kind === 'designer' && o.designerId !== a.profileId) throw new AppError('This order is not yours.', 'forbidden');
  if (a.kind === 'maker' && o.makerId !== a.profileId) throw new AppError('This order is not yours.', 'forbidden');
  return o;
}
function machineActor(a: Actor): MachineActor { return a.kind === 'ops' ? 'threadline' : a.kind; }
function move(d: DB, o: T.Order, a: Actor | 'system', event: OrderEvent) {
  const actor: MachineActor = a === 'system' ? 'system' : machineActor(a);
  o.status = nextStatus(o.status, event, actor);
  o.updatedAt = nowIso();
}
function txn(d: DB, o: T.Order, type: T.TxnType, amount: number, reason: string, actorId: string, disputeId?: string) {
  if (amount <= 0) return undefined;
  const b = balances(d.transactions.filter((t) => t.orderId === o.id));
  if (type.startsWith('release') || type === 'freeze') assertCanMove(b, amount, 'held');
  if (type === 'unfreeze') assertCanMove(b, amount, 'frozen');
  if (type === 'refund' && b.held + b.frozen < amount) throw new AppError('Refund is more than the amount still held.', 'ledger');
  const t: T.Transaction = { id: newId('tx'), orderId: o.id, type, amountPaise: amount, reason, actorId, disputeId, isTest: true, createdAt: nowIso() };
  d.transactions.push(t);
  if (type.startsWith('release')) {
    d.payouts.push({ id: newId('po'), makerId: o.makerId, orderId: o.id, transactionId: t.id, amountPaise: amount, payoutAccountId: d.payoutAccounts.find((p) => p.makerId === o.makerId)?.id, status: 'scheduled', slaDueAt: new Date(Date.now() + d.settings.payoutSlaHours * 3600000).toISOString(), isTest: true, createdAt: t.createdAt });
    notify(d, { recipientProfileId: o.makerId, event: 'payment_released', title: `${formatINR(amount)} released`, body: `${reason} · order ${o.code}. Reaches your account within ${d.settings.payoutSlaHours} hours (test payout).`, deepLink: `/order/${o.id}`, needsAction: false });
  }
  return t;
}
function update(d: DB, o: T.Order, a: Actor | 'threadline', kind: T.StageUpdateKind, note: string, extra: Partial<T.StageUpdate> = {}) {
  const u: T.StageUpdate = { id: newId('su'), orderId: o.id, authorProfileId: a === 'threadline' ? 'threadline' : a.profileId, authorKind: a === 'threadline' ? 'threadline' : a.kind === 'ops' ? 'threadline' : a.kind, stage: o.status, kind, note, photos: [], createdAt: nowIso(), ...extra };
  d.stageUpdates.push(u);
  return u;
}
const makerName = (d: DB, id: T.ID) => d.makerProfiles.find((m) => m.id === id)?.businessName ?? 'The maker';
const designerName = (d: DB, id: T.ID) => d.designerProfiles.find((p) => p.id === id)?.displayName ?? 'The designer';

// ── Briefs ─────────────────────────────────────────────────────────────────
export const briefSchema = z.object({
  title: z.string().trim().min(3, 'Give the brief a short name, e.g. “Block-printed kurtas”.').max(80),
  category: z.string().min(1, 'Pick the craft or service you need.'),
  productType: z.string().min(1, 'Pick what you want made.'),
  description: z.string().max(1000).optional(),
  quantity: z.number({ message: 'Enter how many pieces.' }).int().min(1, 'Enter how many pieces.').max(100000),
  sizes: z.record(z.string(), z.number().int().min(0)).default({}),
  spec: z.object({ fabric: z.string().optional(), print: z.string().optional(), colours: z.number().int().min(0).max(12).optional(), notes: z.string().max(1000).optional() }).default({}),
  targetPricePaise: z.number().int().positive().optional(),
  deadline: z.string().optional(),
  deliverCity: z.string().optional(),
  productionCity: z.string().optional(),
  fabricSupply: z.enum(['designer', 'maker_on_spec', 'help_source']),
  fabricPrefs: z.string().max(300).optional(),
  materialId: z.string().optional(),
  hasTechPack: z.boolean().default(false),
  techPackName: z.string().optional(),
  runMode: z.enum(['self', 'managed']).default('self'),
});
export type BriefInput = z.input<typeof briefSchema>;

/** Partial save while editing (drafts autosave); full validation happens on send. */
export async function saveBriefDraft(id: T.ID | undefined, input: Partial<BriefInput>, attachments?: { uri: string; name: string; kind: T.BriefAttachment['kind'] }[], requestedMakerId?: T.ID): Promise<T.ID> {
  return write((d) => {
    const a = actorOf(d);
    const me = designerOf(d, a);
    let b = id ? ownBrief(d, a, id) : undefined;
    if (b && b.status !== 'draft') throw new AppError('This brief has been sent. Start a new brief to change it.', 'locked');
    if (!b) {
      b = { id: newId('b'), designerId: me.id, title: 'Untitled brief', category: '', productType: '', quantity: 0, sizes: {}, spec: {}, fabricSupply: 'designer', hasTechPack: false, runMode: 'self', status: 'draft', isDemo: false, createdAt: nowIso(), updatedAt: nowIso() };
      d.briefs.push(b);
      if (requestedMakerId) {
        const m = d.makerProfiles.find((x) => x.id === requestedMakerId);
        if (m && m.userId !== a.userId) d.briefMakers.push({ id: newId('bm'), briefId: b.id, makerId: m.id, rank: 0, reason: 'direct_request', reasonDetail: 'You asked this maker to quote', status: 'shortlisted', createdAt: nowIso() });
      }
    }
    const clean = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    Object.assign(b, clean, { updatedAt: nowIso() });
    if (attachments) {
      d.briefAttachments = d.briefAttachments.filter((x) => x.briefId !== b!.id);
      for (const f of attachments) d.briefAttachments.push({ id: newId('ba'), briefId: b.id, uri: f.uri, name: f.name, kind: f.kind, createdAt: nowIso() });
    }
    return b.id;
  });
}

export async function deleteDraft(id: T.ID) {
  return write((d) => {
    const a = actorOf(d);
    const b = ownBrief(d, a, id);
    if (b.status !== 'draft') throw new AppError('Only drafts can be deleted. Sent briefs stay on record.', 'locked');
    d.briefs = d.briefs.filter((x) => x.id !== id);
    d.briefMakers = d.briefMakers.filter((x) => x.briefId !== id);
    d.briefAttachments = d.briefAttachments.filter((x) => x.briefId !== id);
  });
}

function pricePoints(d: DB): PricePoint[] {
  const pts: PricePoint[] = [];
  for (const q of d.quotes) {
    if (q.status === 'withdrawn' || !q.isComplete) continue;
    const b = d.briefs.find((x) => x.id === q.briefId);
    if (!b) continue;
    pts.push({ category: b.category, landedPerPiecePaise: q.landedPerPiecePaise, quantity: q.quantity, fabricIncluded: b.fabricSupply !== 'designer', source: q.status === 'accepted' ? 'order' : 'quote' });
  }
  return pts;
}

export async function runBudgetCheck(input: Pick<BriefInput, 'category' | 'quantity' | 'targetPricePaise' | 'fabricSupply' | 'deadline' | 'spec'>) {
  return read((d) => budgetCheck({ ...input, spec: input.spec ?? {} } as T.Brief, pricePoints(d), d.makerProfiles.filter((m) => m.verificationStatus !== 'unclaimed'), d.settings));
}

export async function saveBudgetCheck(id: T.ID, result: T.BudgetCheckResult) {
  return write((d) => { const b = ownBrief(d, actorOf(d), id); b.budgetCheck = result; });
}

export interface BriefMakerVM { bm: T.BriefMaker; maker: T.MakerProfile; quote?: T.Quote; flags: ReturnType<typeof quoteFlags>; totals?: ReturnType<typeof quoteTotals> }

export async function getBrief(id: T.ID) {
  return read((d) => {
    const a = actorOf(d);
    const b = ownBrief(d, a, id);
    const now = new Date();
    // Declined makers are never shown to the designer — not even as a count.
    const makers: BriefMakerVM[] = d.briefMakers
      .filter((x) => x.briefId === b.id && x.status !== 'declined' && x.status !== 'removed')
      .sort((x, y) => x.rank - y.rank)
      .map((bm) => {
        const quote = d.quotes.filter((q) => q.briefId === b.id && q.makerId === bm.makerId && q.status !== 'withdrawn').sort((x, y) => y.version - x.version)[0];
        return { bm, maker: d.makerProfiles.find((m) => m.id === bm.makerId)!, quote, flags: quote ? quoteFlags(quote, b, now) : [], totals: quote ? quoteTotals(quote, quote.quantity) : undefined };
      });
    const order = d.orders.find((o) => o.briefId === b.id && o.kind !== 'trial_sample');
    const trials = d.orders.filter((o) => o.briefId === b.id && o.kind === 'trial_sample');
    const sentHoursAgo = b.sentAt ? (now.getTime() - new Date(b.sentAt).getTime()) / 3600000 : 0;
    const quoted = makers.filter((m) => m.quote).length;
    return {
      brief: b,
      attachments: d.briefAttachments.filter((x) => x.briefId === b.id),
      makers,
      questions: d.briefQuestions.filter((q) => q.briefId === b.id).map((q) => ({ q, maker: d.makerProfiles.find((m) => m.id === q.makerId)! })),
      order,
      trials,
      quoted,
      shouldWiden: !!b.sentAt && quoted < d.settings.quotesTargetCount && sentHoursAgo >= d.settings.quotesWindowHours && b.status !== 'booked',
      settings: d.settings,
      designer: d.designerProfiles.find((p) => p.id === b.designerId)!,
    };
  });
}

export async function listProjects() {
  return read((d) => {
    const a = actorOf(d);
    const me = designerOf(d, a);
    return d.briefs.filter((b) => b.designerId === me.id).sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)).map((b) => {
      const order = d.orders.find((o) => o.briefId === b.id && o.kind !== 'trial_sample');
      const quotes = d.quotes.filter((q) => q.briefId === b.id && q.status !== 'withdrawn').length;
      const turn = order ? statusMeta[order.status].turn : b.status === 'draft' ? 'designer' : b.status === 'quotes_ready' ? 'designer' : 'maker';
      return { brief: b, order, quotes, turn, maker: order ? d.makerProfiles.find((m) => m.id === order.makerId) : undefined };
    });
  });
}

/** Vouched shortlist for a draft brief (IA flow 07). Pure read: nothing is sent yet. */
export async function shortlistFor(id: T.ID) {
  return read((d) => {
    const a = actorOf(d);
    const b = ownBrief(d, a, id);
    const me = designerOf(d, a);
    const direct = d.briefMakers.filter((x) => x.briefId === b.id && x.reason === 'direct_request').map((x) => x.makerId);
    const result = matchMakers({
      brief: b, makers: d.makerProfiles, vouches: d.vouches, network: buildNetwork(me.id, d.circleMembers), designerUserId: a.userId,
      excludeMakerIds: direct, savedMakerIds: d.savedItems.filter((s) => s.designerId === me.id && s.itemType === 'maker').map((s) => s.itemId), settings: d.settings,
    });
    const directMakers = direct.map((mid) => d.makerProfiles.find((m) => m.id === mid)!).filter(Boolean);
    return { ...result, directMakers, settings: d.settings };
  });
}

function validateForSend(b: T.Brief) {
  const r = briefSchema.safeParse(b);
  if (!r.success) throw new AppError(r.error.issues[0]?.message ?? 'Some brief details are missing.', 'invalid');
  if (b.deadline && new Date(b.deadline).getTime() < Date.now() + 3 * DAY) throw new AppError('Set a deadline at least 3 days away so makers can quote.', 'invalid');
}

export async function sendBrief(id: T.ID, makerIds: T.ID[], reasons: Record<T.ID, { reason: T.MatchReason; detail: string }>) {
  return write((d) => {
    const a = actorOf(d);
    const b = ownBrief(d, a, id);
    if (b.status !== 'draft') throw new AppError('This brief was already sent.', 'locked');
    validateForSend(b);
    const unique = [...new Set(makerIds)];
    if (!unique.length) throw new AppError('Pick at least one maker to send the brief to.', 'invalid');
    if (unique.length > d.settings.shortlistMax) throw new AppError(`Send to at most ${d.settings.shortlistMax} makers so each one gets a fair look.`, 'invalid');
    const me = designerOf(d, a);
    unique.forEach((mid, i) => {
      const m = d.makerProfiles.find((x) => x.id === mid);
      if (!m || m.verificationStatus === 'unclaimed' || m.verificationStatus === 'suspended') throw new AppError('One of these makers cannot take requests right now.', 'invalid');
      if (m.userId === a.userId) throw new AppError('You cannot send a brief to your own maker page.', 'forbidden');
      let bm = d.briefMakers.find((x) => x.briefId === b.id && x.makerId === mid);
      if (!bm) { bm = { id: newId('bm'), briefId: b.id, makerId: mid, rank: i + 1, reason: reasons[mid]?.reason ?? 'verified', reasonDetail: reasons[mid]?.detail ?? '', status: 'shortlisted', createdAt: nowIso() }; d.briefMakers.push(bm); }
      bm.status = 'sent'; bm.sentAt = nowIso(); bm.rank = i + 1;
      notify(d, { recipientProfileId: mid, event: 'new_request', title: `New request: ${b.title}`, body: `${me.displayName}${me.city ? `, ${me.city}` : ''} · ${b.quantity} pcs${b.deadline ? ` · needed by ${new Date(b.deadline).toDateString().slice(4, 10)}` : ''}.`, deepLink: `/request/${b.id}`, needsAction: true });
    });
    d.briefMakers = d.briefMakers.filter((x) => x.briefId !== b.id || unique.includes(x.makerId));
    b.status = 'sent'; b.sentAt = nowIso(); b.updatedAt = nowIso();
    audit(d, { actorId: a.userId, action: 'brief.send', entity: 'brief', entityId: b.id, after: { makers: unique } });
  });
}

/** Fewer than the target number of quotes after the window: add more makers who fit, and say so. */
export async function widenSearch(id: T.ID) {
  return write((d) => {
    const a = actorOf(d);
    const b = ownBrief(d, a, id);
    const me = designerOf(d, a);
    const already = d.briefMakers.filter((x) => x.briefId === b.id).map((x) => x.makerId);
    const r = matchMakers({ brief: b, makers: d.makerProfiles, vouches: d.vouches, network: buildNetwork(me.id, d.circleMembers), designerUserId: a.userId, excludeMakerIds: already, settings: { ...d.settings, shortlistMax: 2 } });
    for (const c of r.shortlist) {
      d.briefMakers.push({ id: newId('bm'), briefId: b.id, makerId: c.maker.id, rank: already.length + 1, reason: 'widened', reasonDetail: `Added when the search widened · ${c.reasonDetail}`, status: 'sent', sentAt: nowIso(), createdAt: nowIso() });
      notify(d, { recipientProfileId: c.maker.id, event: 'new_request', title: `New request: ${b.title}`, body: `${me.displayName} · ${b.quantity} pcs.`, deepLink: `/request/${b.id}`, needsAction: true });
    }
    return r.shortlist.map((c) => c.maker.businessName);
  });
}

export async function answerQuestion(questionId: T.ID, answer: string) {
  const text = z.string().trim().min(2, 'Write an answer.').max(800).parse(answer);
  return write((d) => {
    const a = actorOf(d);
    const q = d.briefQuestions.find((x) => x.id === questionId);
    if (!q) throw new AppError('This question no longer exists.', 'not_found');
    ownBrief(d, a, q.briefId);
    q.answer = text; q.answeredAt = nowIso();
    notify(d, { recipientProfileId: q.makerId, event: 'question_answered', title: 'Your question was answered', body: text.slice(0, 120), deepLink: `/request/${q.briefId}`, needsAction: true });
  });
}

// ── Maker side of a request (used by the Partner app in Phase 4 and the demo panel) ──
export const quoteSchema = z.object({
  pricePerPiecePaise: z.number().int().positive('Enter your price per piece.'),
  fabricCostPaise: z.number().int().min(0),
  sampleCostPaise: z.number().int().min(0),
  deliveryCostPaise: z.number().int().min(0),
  otherCharges: z.array(z.object({ label: z.string().min(1), amountPaise: z.number().int().min(0) })).default([]),
  gstRatePct: z.number().min(0).max(28),
  inclusions: z.array(z.string()).min(1, 'Tick what your price includes.'),
  exclusions: z.array(z.string()).default([]),
  moq: z.number().int().min(1),
  leadTimeDays: z.number().int().min(1, 'Enter how many days you need.').max(365),
  quantity: z.number().int().min(1),
  note: z.string().max(500).optional(),
});

export function submitQuoteTx(d: DB, a: Actor, briefId: T.ID, input: z.input<typeof quoteSchema>) {
  const m = makerOf(d, a);
  const v = quoteSchema.parse(input);
  const b = d.briefs.find((x) => x.id === briefId);
  const bm = d.briefMakers.find((x) => x.briefId === briefId && x.makerId === m.id);
  if (!b || !bm || bm.status === 'shortlisted') throw new AppError('This request was not sent to you.', 'forbidden');
  if (bm.status === 'declined') throw new AppError('You declined this request.', 'locked');
  if (!['sent', 'quoting', 'quotes_ready'].includes(b.status)) throw new AppError('This brief is no longer taking quotes.', 'locked');
  const designer = d.designerProfiles.find((p) => p.id === b.designerId)!;
  if (designer.userId === m.userId) throw new AppError('You cannot quote on your own brief.', 'forbidden');
  // Quotes are immutable once sent: a new quote withdraws the old one and bumps the version.
  const prev = d.quotes.filter((q) => q.briefId === briefId && q.makerId === m.id && q.status === 'submitted');
  prev.forEach((q) => (q.status = 'withdrawn'));
  const totals = quoteTotals(v, v.quantity);
  const q: T.Quote = {
    id: newId('q'), briefId, makerId: m.id, version: d.quotes.filter((x) => x.briefId === briefId && x.makerId === m.id).length + 1,
    status: 'submitted', ...v, validUntil: new Date(Date.now() + d.settings.quoteValidityDays * DAY).toISOString(), createdAt: nowIso(),
    totalPaise: totals.totalPaise, landedPerPiecePaise: totals.landedPerPiecePaise, isComplete: false,
  };
  q.isComplete = isComplete(quoteFlags(q, b));
  d.quotes.push(q);
  bm.status = 'quoted';
  b.status = 'quotes_ready'; b.updatedAt = nowIso();
  notify(d, { recipientProfileId: b.designerId, event: 'quote', title: `${m.businessName} quoted ${formatINR(q.landedPerPiecePaise)}/pc`, body: `For ${b.title}. Valid for ${d.settings.quoteValidityDays} days.`, deepLink: `/brief/${b.id}`, needsAction: true });
  return q;
}

export function declineRequestTx(d: DB, a: Actor, briefId: T.ID, reason: string) {
  const m = makerOf(d, a);
  const bm = d.briefMakers.find((x) => x.briefId === briefId && x.makerId === m.id);
  if (!bm) throw new AppError('This request was not sent to you.', 'forbidden');
  bm.status = 'declined'; bm.declinedReason = reason; // never shown to the designer
}

export function askQuestionTx(d: DB, a: Actor, briefId: T.ID, question: string) {
  const m = makerOf(d, a);
  const text = z.string().trim().min(5, 'Write your question.').max(500).parse(question);
  const bm = d.briefMakers.find((x) => x.briefId === briefId && x.makerId === m.id);
  const b = d.briefs.find((x) => x.id === briefId);
  if (!bm || !b) throw new AppError('This request was not sent to you.', 'forbidden');
  bm.status = bm.status === 'quoted' ? 'quoted' : 'asked';
  d.briefQuestions.push({ id: newId('bq'), briefId, makerId: m.id, question: text, createdAt: nowIso() });
  notify(d, { recipientProfileId: b.designerId, event: 'question', title: `${m.businessName} asks before quoting`, body: text, deepLink: `/brief/${briefId}`, needsAction: true });
}

// ── Booking and protected payment (sandbox) ────────────────────────────────
export const bookSchema = z.object({
  advanceApproved: z.boolean(),
  method: z.enum(['upi', 'card', 'netbanking']),
  upiId: z.string().optional(),
  gstin: z.string().trim().regex(/^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'That GSTIN does not look right. It has 15 characters, like 27ABCDE1234F1Z5.').optional(),
  shipping: z.enum(['maker', 'threadline_pickup']).default('maker'),
});

export async function bookingPreview(quoteId: T.ID, kind: T.OrderKind = 'standard') {
  return read((d) => {
    const a = actorOf(d);
    const me = designerOf(d, a);
    const q = d.quotes.find((x) => x.id === quoteId);
    if (!q) throw new AppError('This quote no longer exists.', 'not_found');
    const b = ownBrief(d, a, q.briefId);
    const k: T.OrderKind = b.parentOrderId ? 'repeat' : kind;
    const rule = chooseFeeRule({ kind: k, designerOrdersPlaced: me.ordersPlaced }, d.settings);
    const fees = computeFees(q.totalPaise, rule, d.settings);
    return {
      quote: q, brief: b, maker: d.makerProfiles.find((m) => m.id === q.makerId)!, designer: me, kind: k, fees,
      schedule: (adv: boolean) => releaseSchedule(q.totalPaise, k === 'trial_sample' ? 'full' : 'staged', d.settings.stagedSplit, adv),
      split: d.settings.stagedSplit, totals: quoteTotals(q, q.quantity), flags: quoteFlags(q, b), settings: d.settings,
    };
  });
}

export async function bookAndPay(quoteId: T.ID, input: z.input<typeof bookSchema>, kind: T.OrderKind = 'standard') {
  const v = bookSchema.parse(input);
  type Out = { ok: true; orderId: T.ID } | { ok: false; message: string };
  const out = await write<Out>((d) => {
    const a = actorOf(d);
    const me = designerOf(d, a);
    const q = d.quotes.find((x) => x.id === quoteId);
    if (!q) throw new AppError('This quote no longer exists.', 'not_found');
    const b = ownBrief(d, a, q.briefId);
    if (q.status !== 'submitted') throw new AppError('This quote is no longer open. Ask the maker to renew it.', 'locked');
    if (new Date(q.validUntil).getTime() < Date.now()) throw new AppError('This quote has expired. Ask the maker to renew it.', 'expired');
    if (!q.isComplete) throw new AppError('This quote is missing required lines. Ask the maker to complete it before booking.', 'incomplete');
    if (kind !== 'trial_sample' && d.orders.some((o) => o.briefId === b.id && o.kind !== 'trial_sample' && o.status !== 'cancelled')) throw new AppError('This brief is already booked.', 'locked');
    const maker = d.makerProfiles.find((m) => m.id === q.makerId)!;
    if (maker.userId === a.userId) throw new AppError('You cannot book your own maker page.', 'forbidden');
    const k: T.OrderKind = b.parentOrderId && kind !== 'trial_sample' ? 'repeat' : kind;
    const rule = chooseFeeRule({ kind: k, designerOrdersPlaced: me.ordersPlaced }, d.settings);
    const fees = computeFees(q.totalPaise, rule, d.settings);
    // Sandbox gateway: a UPI ID starting with "fail" simulates a declined payment. No money is ever taken.
    if (v.method === 'upi' && /^fail/i.test(v.upiId ?? '')) {
      d.payments.push({ id: newId('pay'), orderId: 'none', payerDesignerId: me.id, gateway: 'sandbox', gatewayRef: newId('sbx'), amountPaise: fees.designerPaysPaise, feePaise: fees.feePaise, gstOnFeePaise: fees.gstOnFeePaise, method: v.method, status: 'failed', failureReason: 'Declined by bank (test)', isTest: true, createdAt: nowIso() });
      return { ok: false, message: 'Payment did not go through. No money has left your account. The bank declined it (test). Try another method; the quote is held for 30 minutes.' };
    }
    const seq = ++d.counters.order;
    const o: T.Order = {
      id: newId('o'), code: `TL-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`, briefId: b.id, quoteId: q.id, designerId: me.id, makerId: q.makerId,
      kind: k, status: 'paid_protected', quantity: q.quantity, agreedTotalPaise: q.totalPaise, platformFeePaise: fees.feePaise, feeRule: rule,
      paymentPlan: k === 'trial_sample' ? 'full' : 'staged', split: d.settings.stagedSplit, advanceApproved: k === 'trial_sample' ? false : v.advanceApproved, delaysPosted: 0,
      dueDate: new Date(Date.now() + (q.leadTimeDays + 2) * DAY).toISOString(), confirmBy: new Date(Date.now() + d.settings.makerConfirmHours * 3600000).toISOString(),
      sampleRevisions: 0, fabricBy: b.fabricSupply, shipping: v.shipping, isTest: true, createdAt: nowIso(), updatedAt: nowIso(),
    };
    d.orders.push(o);
    const pay: T.Payment = { id: newId('pay'), orderId: o.id, payerDesignerId: me.id, gateway: 'sandbox', gatewayRef: newId('sbx'), amountPaise: fees.designerPaysPaise, feePaise: fees.feePaise, gstOnFeePaise: fees.gstOnFeePaise, method: v.method, status: 'captured', isTest: true, createdAt: nowIso() };
    d.payments.push(pay);
    d.transactions.push({ id: newId('tx'), orderId: o.id, paymentId: pay.id, type: 'hold', amountPaise: o.agreedTotalPaise, reason: 'Paid into protected payment (test)', actorId: a.userId, isTest: true, createdAt: nowIso() });
    if (fees.feePaise) d.transactions.push({ id: newId('tx'), orderId: o.id, paymentId: pay.id, type: 'fee', amountPaise: fees.feePaise, reason: `Threadline fee (${rule.replace(/_/g, ' ')}), paid by designer`, actorId: a.userId, isTest: true, createdAt: nowIso() });
    if (v.gstin) me.gstin = v.gstin;
    if (k !== 'trial_sample') {
      me.ordersPlaced += 1;
      q.status = 'accepted';
      d.quotes.filter((x) => x.briefId === b.id && x.id !== q.id && x.status === 'submitted').forEach((x) => (x.status = 'not_chosen'));
      b.status = 'booked'; b.updatedAt = nowIso();
    }
    let c = d.conversations.find((x) => x.orderId === o.id);
    if (!c) { c = { id: newId('cv'), designerId: me.id, makerId: q.makerId, orderId: o.id, createdAt: nowIso() }; d.conversations.push(c); }
    update(d, o, 'threadline', 'system', `${me.displayName} paid ${formatINR(o.agreedTotalPaise)} into protected payment (test). ${maker.businessName} has ${d.settings.makerConfirmHours} hours to confirm.`);
    notify(d, { recipientProfileId: o.makerId, event: 'order_booked', title: `${me.displayName} booked your quote`, body: `Confirm ${o.code} within ${d.settings.makerConfirmHours} hours to start${o.advanceApproved ? ' and receive your material advance' : ''}.`, deepLink: `/order/${o.id}`, needsAction: true });
    audit(d, { actorId: a.userId, action: 'order.book', entity: 'order', entityId: o.id, after: { quote: q.id, fee: fees } });
    return { ok: true, orderId: o.id };
  });
  if (!out.ok) throw new AppError(out.message, 'payment_failed');
  return out.orderId;
}

// ── Order Thread ───────────────────────────────────────────────────────────
export async function getOrder(id: T.ID) {
  return read((d) => {
    const a = actorOf(d);
    const o = orderFor(d, a, id);
    const b = d.briefs.find((x) => x.id === o.briefId)!;
    const q = d.quotes.find((x) => x.id === o.quoteId)!;
    const bal = balances(d.transactions.filter((t) => t.orderId === o.id));
    const schedule = releaseSchedule(o.agreedTotalPaise, o.paymentPlan, o.split, o.advanceApproved);
    const viewer: MachineActor = machineActor(a);
    const disputes = d.disputes.filter((x) => x.orderId === o.id);
    return {
      order: o, brief: b, quote: q, viewer,
      maker: d.makerProfiles.find((m) => m.id === o.makerId)!,
      designer: d.designerProfiles.find((p) => p.id === o.designerId)!,
      contact: ['paid_protected', 'cancelled', 'maker_not_confirmed', 'declined_by_maker'].includes(o.status) ? undefined : d.makerContacts.find((c) => c.makerId === o.makerId),
      updates: d.stageUpdates.filter((u) => u.orderId === o.id).sort((x, y) => x.createdAt.localeCompare(y.createdAt)),
      sampleReviews: d.sampleReviews.filter((x) => x.orderId === o.id),
      changes: d.changeRequests.filter((x) => x.orderId === o.id),
      inspection: d.inspections.find((x) => x.orderId === o.id),
      disputes, disputeEvents: d.disputeEvents.filter((e) => disputes.some((x) => x.id === e.disputeId)),
      transactions: d.transactions.filter((t) => t.orderId === o.id).sort((x, y) => x.createdAt.localeCompare(y.createdAt)),
      balances: bal, schedule, timeline: timelineState(o.status), meta: statusMeta[o.status],
      events: availableEvents(o.status, viewer),
      conversationId: d.conversations.find((c) => c.orderId === o.id)?.id,
      review: d.reviews.find((r) => r.orderId === o.id),
      myVouch: d.vouches.find((v) => v.voucherDesignerId === o.designerId && v.makerId === o.makerId && v.status === 'active'),
      notes: d.orderNotes.filter((n) => n.orderId === o.id),
      inspectionHours: inspectionHours(o.quantity, d.settings),
      settings: d.settings,
      demo: backendMode === 'local',
    };
  });
}
export type OrderVM = Awaited<ReturnType<typeof getOrder>>;

// Maker transactions
export function confirmOrderTx(d: DB, a: Actor, id: T.ID) {
  const o = orderFor(d, a, id);
  makerOf(d, a);
  move(d, o, a, 'maker_confirm');
  const m = d.makerProfiles.find((x) => x.id === o.makerId)!;
  m.capacityCommittedPcs += o.quantity;
  const s = releaseSchedule(o.agreedTotalPaise, o.paymentPlan, o.split, o.advanceApproved);
  txn(d, o, 'release_advance', s.advance, 'Maker confirmed: material advance', a.userId);
  update(d, o, a, 'confirm', `Confirmed.${s.advance ? ` Material advance of ${formatINR(s.advance)} released.` : ''}`);
  notify(d, { recipientProfileId: o.designerId, event: 'confirmed', title: `${m.businessName} confirmed ${o.code}`, body: o.fabricBy === 'designer' ? 'Send your fabric and mark it sent in the Order Thread.' : 'Sampling starts now.', deepLink: `/order/${o.id}`, needsAction: o.fabricBy === 'designer' });
}

export function cannotTakeTx(d: DB, a: Actor, id: T.ID, reason: string) {
  const o = orderFor(d, a, id);
  makerOf(d, a);
  move(d, o, a, 'maker_cannot_take');
  const b = balances(d.transactions.filter((t) => t.orderId === o.id));
  txn(d, o, 'refund', b.held, 'Maker could not take the order: full refund', a.userId);
  update(d, o, a, 'system', `Could not take this order: ${reason}`);
  notify(d, { recipientProfileId: o.designerId, event: 'declined', title: `${makerName(d, o.makerId)} cannot take ${o.code}`, body: 'You get a full refund (test). Pick another quote from your brief.', deepLink: `/brief/${o.briefId}`, needsAction: true });
}

export function makerProgressTx(d: DB, a: Actor, id: T.ID, event: 'fabric_received' | 'start_sampling' | 'submit_sample' | 'start_production' | 'start_qc' | 'qc_passed', note: string, extra: { count?: number; photos?: string[] } = {}) {
  const o = orderFor(d, a, id);
  makerOf(d, a);
  if (event === 'start_production' && o.status !== 'sample_approved' && o.kind !== 'trial_sample') throw new AppError('The designer approves the pre-production sample before the full run starts.', 'locked');
  if (event === 'start_sampling' && o.kind === 'trial_sample') throw new AppError('A trial sample is made directly; there is no pre-production sample.', 'locked');
  if (event === 'fabric_received' && (extra.count == null || extra.count < 0)) throw new AppError('Count the fabric when it arrives and enter the number.', 'invalid');
  move(d, o, a, event);
  const kind: T.StageUpdateKind = event === 'fabric_received' ? 'fabric_count' : event === 'submit_sample' ? 'sample' : event.startsWith('start_qc') || event === 'qc_passed' ? 'qc' : 'progress';
  update(d, o, a, kind, note || ({ fabric_received: 'Fabric received and counted.', start_sampling: 'Making the pre-production sample.', submit_sample: 'Pre-production sample ready.', start_production: 'Full run started.', start_qc: 'Quality check against the sample.', qc_passed: 'Packed. Final count done.' } as const)[event], { count: extra.count, photos: extra.photos ?? [] });
  if (event === 'submit_sample') notify(d, { recipientProfileId: o.designerId, event: 'sample_ready', title: `Sample ready for ${o.code}`, body: `${makerName(d, o.makerId)} posted photos. Approving releases the next payment.`, deepLink: `/order/${o.id}`, needsAction: true });
  else notify(d, { recipientProfileId: o.designerId, event: 'stage', title: `${o.code}: ${statusMeta[o.status].label}`, body: note.slice(0, 120), deepLink: `/order/${o.id}`, needsAction: false });
}

export function postDelayTx(d: DB, a: Actor, id: T.ID, newDate: string, reason: string) {
  const o = orderFor(d, a, id);
  makerOf(d, a);
  const r = z.string().trim().min(5, 'Say why, so the designer can plan.').parse(reason);
  if (new Date(newDate).getTime() <= Date.now()) throw new AppError('Pick a new date in the future.', 'invalid');
  const due = o.revisedDueDate ?? o.dueDate;
  if (due && new Date(newDate).getTime() <= new Date(due).getTime()) throw new AppError('A delay moves the date later. Pick a date after the current due date.', 'invalid');
  if (['dispatched', 'delivered', 'accepted', 'closed', 'cancelled'].includes(o.status)) throw new AppError('This order can no longer be delayed.', 'locked');
  o.pendingDelay = { newDate, reason: r, postedAt: nowIso() };
  o.delaysPosted += 1;
  update(d, o, a, 'delay', r, { newDueDate: newDate, delayReason: r });
  notify(d, { recipientProfileId: o.designerId, event: 'delay', title: `${o.code} is running late`, body: `New date ${new Date(newDate).toDateString().slice(4, 10)}: ${r}${o.delaysPosted > 1 ? ' This is the second delay, so Threadline is watching it too.' : ''}`, deepLink: `/order/${o.id}`, needsAction: true });
}

export function dispatchTx(d: DB, a: Actor, id: T.ID, tracking: { carrier: string; number: string }, count: number) {
  const o = orderFor(d, a, id);
  makerOf(d, a);
  if (!tracking.carrier.trim() || !tracking.number.trim()) throw new AppError('Add the courier name and tracking number.', 'invalid');
  if (count !== o.quantity) throw new AppError(`Count shows ${count}, the order is ${o.quantity}. Post a note to the designer before sending a short shipment.`, 'invalid');
  move(d, o, a, 'dispatch');
  o.tracking = tracking;
  update(d, o, a, 'dispatch', `Dispatched ${count} pieces with ${tracking.carrier}.`, { tracking, count });
  notify(d, { recipientProfileId: o.designerId, event: 'dispatched', title: `${o.code} is on its way`, body: `${tracking.carrier} · ${tracking.number}`, deepLink: `/order/${o.id}`, needsAction: false });
}

// Designer commands
export async function markFabricSent(id: T.ID, note: string) {
  return write((d) => {
    const a = actorOf(d); const o = orderFor(d, a, id);
    move(d, o, a, 'fabric_sent');
    update(d, o, a, 'progress', note || 'Fabric sent to the maker.');
    notify(d, { recipientProfileId: o.makerId, event: 'fabric_sent', title: `${designerName(d, o.designerId)} sent the fabric for ${o.code}`, body: note || 'Fabric sent.', deepLink: `/order/${o.id}`, needsAction: true });
  });
}

export async function approveSample(id: T.ID) {
  return write((d) => {
    const a = actorOf(d);
    const o = orderFor(d, a, id);
    move(d, o, a, 'approve_sample');
    const s = releaseSchedule(o.agreedTotalPaise, o.paymentPlan, o.split, o.advanceApproved);
    txn(d, o, 'release_sample', s.sample, 'Sample approved', a.userId);
    d.sampleReviews.push({ id: newId('sr'), orderId: o.id, decision: 'approved', revisionNo: o.sampleRevisions, createdAt: nowIso() });
    update(d, o, a, 'system', `Sample approved.${s.sample ? ` ${formatINR(s.sample)} released to ${makerName(d, o.makerId)}.` : ''}`);
    notify(d, { recipientProfileId: o.makerId, event: 'sample_approved', title: `${designerName(d, o.designerId)} approved the sample for ${o.code}`, body: 'Start the full run.', deepLink: `/order/${o.id}`, needsAction: true });
  });
}

export async function requestSampleChanges(id: T.ID, notes: string) {
  const text = z.string().trim().min(5, 'Say what should change.').max(800).parse(notes);
  return write((d) => {
    const a = actorOf(d);
    const o = orderFor(d, a, id);
    if (o.sampleRevisions >= d.settings.freeSampleRevisions + 1) throw new AppError('This sample has already been revised. Report a problem or ask Threadline to step in.', 'locked');
    move(d, o, a, 'request_changes');
    o.sampleRevisions += 1;
    d.sampleReviews.push({ id: newId('sr'), orderId: o.id, decision: 'changes', notes: text, revisionNo: o.sampleRevisions, createdAt: nowIso() });
    update(d, o, a, 'system', `Changes requested: ${text}`);
    notify(d, { recipientProfileId: o.makerId, event: 'sample_changes', title: `Changes requested on ${o.code}`, body: text.slice(0, 120), deepLink: `/order/${o.id}`, needsAction: true });
  });
}

export async function respondToDelay(id: T.ID, accept: boolean) {
  return write((d) => {
    const a = actorOf(d);
    const o = orderFor(d, a, id);
    if (a.kind !== 'designer') throw new AppError('Only the designer decides on a delay.', 'forbidden');
    if (!o.pendingDelay) throw new AppError('There is no delay waiting for you.', 'invalid');
    if (accept) {
      o.revisedDueDate = o.pendingDelay.newDate;
      update(d, o, a, 'system', `New date accepted: ${new Date(o.pendingDelay.newDate).toDateString().slice(4, 15)}.`);
      notify(d, { recipientProfileId: o.makerId, event: 'delay_accepted', title: `${designerName(d, o.designerId)} accepted your new date for ${o.code}`, body: '', deepLink: `/order/${o.id}`, needsAction: false });
      o.pendingDelay = undefined;
    } else {
      o.pendingDelay = undefined;
      cancelTx(d, a, o, 'Delay not accepted: cancelled the unstarted part');
    }
  });
}

function cancelTx(d: DB, a: Actor, o: T.Order, reason: string) {
  const b = balances(d.transactions.filter((t) => t.orderId === o.id));
  const r = cancellationRefund(o, b);
  move(d, o, a, 'cancel');
  txn(d, o, 'refund', r.refund, `${reason}${r.settled ? '' : ' (amount rule is provisional)'}`, a.userId);
  const m = d.makerProfiles.find((x) => x.id === o.makerId)!;
  m.capacityCommittedPcs = Math.max(0, m.capacityCommittedPcs - o.quantity);
  update(d, o, a, 'system', `Order cancelled. ${formatINR(r.refund)} refunded to the designer (test).${r.makerKeeps ? ` ${formatINR(r.makerKeeps)} already released stays with the maker for work done.` : ''}`);
  notify(d, { recipientProfileId: o.makerId, event: 'cancelled', title: `${o.code} was cancelled`, body: reason, deepLink: `/order/${o.id}`, needsAction: false });
  return r;
}

export async function cancelOrder(id: T.ID, reason: string) {
  const r = z.string().trim().min(3, 'Pick or write a reason.').parse(reason);
  return write((d) => { const a = actorOf(d); return cancelTx(d, a, orderFor(d, a, id), `Cancelled by designer: ${r}`); });
}

export async function cancellationPreview(id: T.ID) {
  return read((d) => { const a = actorOf(d); const o = orderFor(d, a, id); return { ...cancellationRefund(o, balances(d.transactions.filter((t) => t.orderId === o.id))), allowed: availableEvents(o.status, machineActor(a)).includes('cancel') }; });
}

export async function markDelivered(id: T.ID) {
  return write((d) => {
    const a = actorOf(d);
    const o = orderFor(d, a, id);
    move(d, o, a, 'mark_delivered');
    o.deliveredAt = nowIso();
    o.inspectionDeadline = new Date(Date.now() + inspectionHours(o.quantity, d.settings) * 3600000).toISOString();
    update(d, o, a, 'system', `Delivered. Inspection window: ${inspectionHours(o.quantity, d.settings)} hours.`);
  });
}



export const problemSchema = z.object({
  type: z.enum(['late', 'wrong_quantity', 'quality', 'damaged', 'other']),
  pieces: z.number().int().min(1, 'How many pieces are affected?'),
  description: z.string().trim().min(10, 'Describe what you see (at least 10 characters).').max(1000),
  remedy: z.enum(['rework', 'replacement', 'partial_refund', 'full_refund']),
  photos: z.array(z.string()).min(2, 'Add at least 2 photos.'),
});

/** Inspection: accept everything, or accept the good pieces and report the rest in the same step. */
export const inspectSchema = z.object({
  faulty: z.number().int().min(0),
  checklist: z.record(z.string(), z.boolean()).default({}),
  problem: problemSchema.omit({ pieces: true }).optional(),
});

export async function inspectDelivery(id: T.ID, input: z.input<typeof inspectSchema>) {
  const v = inspectSchema.parse(input);
  return write((d) => {
    const a = actorOf(d);
    const o = orderFor(d, a, id);
    if (o.status !== 'delivered') throw new AppError('Inspection opens once the order is delivered.', 'locked');
    if (v.faulty > o.quantity) throw new AppError(`There are only ${o.quantity} pieces in this order.`, 'invalid');
    const b = balances(d.transactions.filter((t) => t.orderId === o.id));
    if (v.faulty === 0) {
      move(d, o, a, 'accept_delivery');
      txn(d, o, 'release_delivery', b.held, 'Delivery accepted', a.userId);
      o.acceptedQuantity = o.quantity;
      d.inspections.push({ id: newId('in'), orderId: o.id, acceptedQty: o.quantity, faultyQty: 0, checklist: v.checklist, decision: 'accept_all', createdAt: nowIso() });
      update(d, o, a, 'system', `All ${o.quantity} pieces accepted. Balance released.`);
      finishOrder(d, o);
      return { frozen: 0, released: b.held };
    }
    if (!v.problem) throw new AppError('Tell us what is wrong with those pieces, with photos, so the maker can fix it.', 'invalid');
    d.inspections.push({ id: newId('in'), orderId: o.id, acceptedQty: o.quantity - v.faulty, faultyQty: v.faulty, checklist: v.checklist, decision: 'accept_part', createdAt: nowIso() });
    const dsp = openProblemTx(d, a, o, { ...v.problem, pieces: v.faulty });
    return { frozen: dsp.frozenAmountPaise, released: b.held - dsp.frozenAmountPaise, dispute: dsp };
  });
}

/** Demo/system: the inspection window ended with no complaint → accepted automatically. */
export function autoAcceptTx(d: DB, o: T.Order) {
  const b = balances(d.transactions.filter((t) => t.orderId === o.id));
  move(d, o, 'system', 'auto_accept');
  txn(d, o, 'release_delivery', b.held, 'Inspection window ended with no complaint', 'system');
  o.acceptedQuantity = o.quantity;
  d.inspections.push({ id: newId('in'), orderId: o.id, acceptedQty: o.quantity, faultyQty: 0, checklist: {}, decision: 'auto_accepted', createdAt: nowIso() });
  update(d, o, 'threadline', 'system', 'Inspection window ended with no complaint. Accepted and balance released.');
  finishOrder(d, o);
}

function finishOrder(d: DB, o: T.Order) {
  const m = d.makerProfiles.find((x) => x.id === o.makerId)!;
  m.capacityCommittedPcs = Math.max(0, m.capacityCommittedPcs - o.quantity);
  m.ordersCompleted += o.kind === 'trial_sample' ? 0 : 1;
  // Saved to My Book automatically.
  if (!d.savedItems.some((s) => s.designerId === o.designerId && s.itemType === 'maker' && s.itemId === o.makerId))
    d.savedItems.push({ id: newId('sv'), designerId: o.designerId, itemType: 'maker', itemId: o.makerId, createdAt: nowIso() });
  // An existing outside vouch becomes order-backed after a Threadline order together.
  const v = d.vouches.find((x) => x.voucherDesignerId === o.designerId && x.makerId === o.makerId && x.status === 'active' && x.kind === 'external');
  if (v && o.kind !== 'trial_sample') { v.kind = 'order_backed'; v.orderId = o.id; }
  notify(d, { recipientProfileId: o.designerId, event: 'accepted', title: `${o.code} complete`, body: 'Saved to My Book. Would you vouch for this maker?', deepLink: `/order/${o.id}`, needsAction: false });
}


/** Holds back only the disputed pieces' value, releases the rest, and opens the problem record. */
function openProblemTx(d: DB, a: Actor, o: T.Order, v: z.output<typeof problemSchema>): T.Dispute {
  if (a.kind !== 'designer') throw new AppError('Only the designer reports a problem with a delivery.', 'forbidden');
  if (o.deliveredAt && Date.now() - new Date(o.deliveredAt).getTime() > d.settings.problemReportDays * DAY) throw new AppError(`Problems are reported within ${d.settings.problemReportDays} days of delivery. Contact Threadline support for anything older.`, 'locked');
  if (v.pieces > o.quantity) throw new AppError(`There are only ${o.quantity} pieces in this order.`, 'invalid');
  const b = balances(d.transactions.filter((t) => t.orderId === o.id));
  let frozen = 0;
  if (b.held > 0) {
    const pa = partAcceptance(o, b.held, v.pieces);
    txn(d, o, 'freeze', pa.frozen, `${v.pieces} pieces disputed`, a.userId);
    txn(d, o, 'release_prorata', pa.release, `${o.quantity - v.pieces} of ${o.quantity} accepted`, a.userId);
    frozen = pa.frozen;
  }
  o.acceptedQuantity = o.quantity - v.pieces;
  move(d, o, a, 'report_problem');
  const dsp: T.Dispute = {
    id: newId('dp'), orderId: o.id, code: `P-${String(++d.counters.dispute).padStart(3, '0')}`, type: v.type, piecesAffected: v.pieces, description: v.description, photos: v.photos,
    frozenAmountPaise: frozen, requestedRemedy: v.remedy, status: 'open', makerRespondBy: new Date(Date.now() + d.settings.makerDisputeReplyHours * 3600000).toISOString(), createdAt: nowIso(), updatedAt: nowIso(),
  };
  d.disputes.push(dsp);
  d.disputeEvents.push({ id: newId('de'), disputeId: dsp.id, actorId: a.profileId, actorKind: 'designer', kind: 'reported', body: `${v.pieces} pieces · ${v.type.replace('_', ' ')} · asks for ${v.remedy.replace('_', ' ')}: ${v.description}`, createdAt: nowIso() });
  update(d, o, a, 'system', frozen
    ? `Problem ${dsp.code}: ${v.pieces} pieces reported. ${formatINR(frozen)} held back; the rest is released to the maker.`
    : `Problem ${dsp.code}: ${v.pieces} pieces reported after payment was released. Threadline reviews any refund.`);
  notify(d, { recipientProfileId: o.makerId, event: 'problem', title: `Problem reported on ${o.code}`, body: `${v.pieces} pieces · ${v.description.slice(0, 80)}. Reply within ${d.settings.makerDisputeReplyHours} hours.`, deepLink: `/order/${o.id}`, needsAction: true });
  return dsp;
}

export async function reportProblem(id: T.ID, input: z.input<typeof problemSchema>) {
  const v = problemSchema.parse(input);
  return write((d) => { const a = actorOf(d); return openProblemTx(d, a, orderFor(d, a, id), v); });
}

export function makerDisputeReplyTx(d: DB, a: Actor, disputeId: T.ID, offer: string) {
  makerOf(d, a);
  const dsp = d.disputes.find((x) => x.id === disputeId);
  if (!dsp) throw new AppError('This problem no longer exists.', 'not_found');
  const o = orderFor(d, a, dsp.orderId);
  dsp.makerResponse = z.string().trim().min(5, 'Offer a fix or explain.').parse(offer);
  dsp.status = 'maker_replied'; dsp.updatedAt = nowIso();
  d.disputeEvents.push({ id: newId('de'), disputeId, actorId: a.profileId, actorKind: 'maker', kind: 'maker_reply', body: dsp.makerResponse, createdAt: nowIso() });
  notify(d, { recipientProfileId: o.designerId, event: 'problem_reply', title: `${makerName(d, o.makerId)} replied about ${dsp.code}`, body: dsp.makerResponse.slice(0, 120), deepLink: `/order/${o.id}`, needsAction: true });
}

export async function resolveProblem(disputeId: T.ID, choice: 'accept_fix' | 'refund' | 'escalate') {
  return write((d) => {
    const a = actorOf(d);
    const dsp = d.disputes.find((x) => x.id === disputeId);
    if (!dsp) throw new AppError('This problem no longer exists.', 'not_found');
    const o = orderFor(d, a, dsp.orderId);
    if (a.kind !== 'designer') throw new AppError('Only the designer chooses here.', 'forbidden');
    if (choice === 'escalate') {
      move(d, o, a, 'escalate'); dsp.status = 'escalated';
      d.disputeEvents.push({ id: newId('de'), disputeId, actorId: a.profileId, actorKind: 'designer', kind: 'escalated', body: `Asked Threadline to decide. Decision within ${d.settings.opsDecisionWorkingDays} working days, from the order record.`, createdAt: nowIso() });
      update(d, o, a, 'system', `${dsp.code} handed to Threadline. The disputed amount stays frozen.`);
      return;
    }
    if (choice === 'refund') {
      txn(d, o, 'refund', dsp.frozenAmountPaise, `${dsp.code}: refund for ${dsp.piecesAffected} pieces`, a.userId, dsp.id);
      dsp.refundPaise = dsp.frozenAmountPaise; dsp.status = 'closed'; dsp.resolutionNote = 'Designer took a refund for the disputed pieces.';
      move(d, o, a, 'resolve_dispute');
      update(d, o, a, 'system', `${dsp.code} closed: ${formatINR(dsp.frozenAmountPaise)} refunded for ${dsp.piecesAffected} pieces (test).`);
    } else {
      dsp.status = 'fix_agreed'; dsp.resolutionNote = `Fix agreed: ${dsp.makerResponse ?? 'rework'}`;
      if (o.status === 'problem_reported') move(d, o, a, 'maker_fix');
      update(d, o, a, 'system', `${dsp.code}: fix agreed. The disputed amount is released when the fixed pieces are accepted.`);
    }
    dsp.updatedAt = nowIso();
    d.disputeEvents.push({ id: newId('de'), disputeId, actorId: a.profileId, actorKind: 'designer', kind: choice, body: dsp.resolutionNote ?? '', createdAt: nowIso() });
    if (o.status === 'accepted') finishOrder(d, o);
  });
}

/** Fixed pieces arrived and are fine: release the frozen part and close the problem. */
export async function acceptFix(disputeId: T.ID) {
  return write((d) => {
    const a = actorOf(d);
    const dsp = d.disputes.find((x) => x.id === disputeId);
    if (!dsp || dsp.status !== 'fix_agreed') throw new AppError('There is no agreed fix waiting for you.', 'invalid');
    const o = orderFor(d, a, dsp.orderId);
    txn(d, o, 'unfreeze', dsp.frozenAmountPaise, `${dsp.code}: fixed pieces accepted`, a.userId, dsp.id);
    txn(d, o, 'release_delivery', dsp.frozenAmountPaise, `${dsp.code}: fixed pieces accepted`, a.userId, dsp.id);
    o.acceptedQuantity = o.quantity;
    dsp.status = 'closed'; dsp.updatedAt = nowIso();
    move(d, o, a, 'resolve_dispute');
    update(d, o, a, 'system', `${dsp.code} closed: fixed pieces accepted, ${formatINR(dsp.frozenAmountPaise)} released.`);
    finishOrder(d, o);
  });
}

export async function leaveReview(id: T.ID, rating: number, text: string) {
  return write((d) => {
    const a = actorOf(d);
    const o = orderFor(d, a, id);
    if (a.kind !== 'designer') throw new AppError('Only the designer reviews an order.', 'forbidden');
    if (!['accepted', 'part_refunded'].includes(o.status)) throw new AppError('You can review once the order is accepted.', 'locked');
    if (d.reviews.some((r) => r.orderId === o.id)) throw new AppError('You already reviewed this order.', 'locked');
    if (rating < 1 || rating > 5) throw new AppError('Pick 1 to 5 stars.', 'invalid');
    d.reviews.push({ id: newId('rv'), orderId: o.id, designerId: o.designerId, makerId: o.makerId, rating, text: text.trim() || undefined, createdAt: nowIso() });
    const m = d.makerProfiles.find((x) => x.id === o.makerId)!;
    const rs = d.reviews.filter((r) => r.makerId === m.id);
    m.ratingAvg = Math.round((rs.reduce((s, r) => s + r.rating, 0) / rs.length) * 10) / 10;
    move(d, o, a, 'review');
    move(d, o, a, 'close');
    o.closedAt = nowIso();
  });
}

export async function closeWithoutReview(id: T.ID) {
  return write((d) => { const a = actorOf(d); const o = orderFor(d, a, id); move(d, o, a, 'close'); o.closedAt = nowIso(); });
}

// Change request after the sample
export async function requestChange(id: T.ID, description: string) {
  const text = z.string().trim().min(10, 'Describe the change (at least 10 characters).').max(800).parse(description);
  return write((d) => {
    const a = actorOf(d);
    const o = orderFor(d, a, id);
    if (!['sample_approved', 'in_production'].includes(o.status)) throw new AppError('Changes after the sample can be asked while production is running.', 'locked');
    d.changeRequests.push({ id: newId('cr'), orderId: o.id, description: text, status: 'requested', createdAt: nowIso() });
    update(d, o, a, 'system', `Change requested: ${text}`);
    notify(d, { recipientProfileId: o.makerId, event: 'change', title: `Change request on ${o.code}`, body: text.slice(0, 120), deepLink: `/order/${o.id}`, needsAction: true });
  });
}

export function priceChangeTx(d: DB, a: Actor, changeId: T.ID, pricePaise: number, newDueDate?: string) {
  makerOf(d, a);
  const c = d.changeRequests.find((x) => x.id === changeId);
  if (!c || c.status !== 'requested') throw new AppError('This change is not waiting for a price.', 'invalid');
  const o = orderFor(d, a, c.orderId);
  c.makerPricePaise = pricePaise; c.newDueDate = newDueDate; c.status = 'priced';
  update(d, o, a, 'system', `Priced the change at ${formatINR(pricePaise)}${newDueDate ? `, new date ${new Date(newDueDate).toDateString().slice(4, 10)}` : ''}.`);
  notify(d, { recipientProfileId: o.designerId, event: 'change_priced', title: `${makerName(d, o.makerId)} priced your change`, body: `${formatINR(pricePaise)}. Approve to continue, or keep the original.`, deepLink: `/order/${o.id}`, needsAction: true });
}

export async function decideChange(changeId: T.ID, approve: boolean) {
  return write((d) => {
    const a = actorOf(d);
    const c = d.changeRequests.find((x) => x.id === changeId);
    if (!c || c.status !== 'priced') throw new AppError('This change has not been priced yet.', 'invalid');
    const o = orderFor(d, a, c.orderId);
    if (approve) {
      txn(d, o, 'change_topup', c.makerPricePaise ?? 0, 'Change approved: paid into protected payment (test)', a.userId);
      o.agreedTotalPaise += c.makerPricePaise ?? 0;
      if (c.newDueDate) o.revisedDueDate = c.newDueDate;
      c.status = 'approved';
      update(d, o, a, 'system', `Change approved. ${formatINR(c.makerPricePaise ?? 0)} added to protected payment, released with the final part.`);
    } else {
      c.status = 'declined';
      update(d, o, a, 'system', 'Kept the original design.');
    }
  });
}

// ── Reorder (IA flow 15) ──────────────────────────────────────────────────
export async function reorderDraft(orderId: T.ID) {
  return read((d) => {
    const a = actorOf(d);
    const o = orderFor(d, a, orderId);
    const b = d.briefs.find((x) => x.id === o.briefId)!;
    const q = d.quotes.find((x) => x.id === o.quoteId)!;
    const me = designerOf(d, a);
    const fees = computeFees(q.totalPaise, chooseFeeRule({ kind: 'repeat', designerOrdersPlaced: me.ordersPlaced }, d.settings), d.settings);
    return { order: o, brief: b, quote: q, maker: d.makerProfiles.find((m) => m.id === o.makerId)!, notes: d.orderNotes.filter((n) => n.orderId === o.id), tookDays: o.deliveredAt ? Math.round((new Date(o.deliveredAt).getTime() - new Date(o.createdAt).getTime()) / DAY) : undefined, repeatFee: fees };
  });
}

export async function sendReorder(orderId: T.ID, input: { quantity: number; deadline?: string; note?: string }) {
  const v = z.object({ quantity: z.number().int().min(1, 'Enter how many pieces.'), deadline: z.string().optional(), note: z.string().max(500).optional() }).parse(input);
  return write((d) => {
    const a = actorOf(d);
    const o = orderFor(d, a, orderId);
    const prev = d.briefs.find((x) => x.id === o.briefId)!;
    const maker = d.makerProfiles.find((m) => m.id === o.makerId)!;
    if (v.quantity < maker.moq) throw new AppError(`${maker.businessName}’s minimum is ${maker.moq} pieces.`, 'invalid');
    const notes = d.orderNotes.filter((n) => n.orderId === o.id).map((n) => n.body);
    const b: T.Brief = {
      ...prev, id: newId('b'), quantity: v.quantity, deadline: v.deadline ?? prev.deadline, status: 'sent', parentOrderId: o.id, sentAt: nowIso(), createdAt: nowIso(), updatedAt: nowIso(), isDemo: false,
      spec: { ...prev.spec, notes: [prev.spec.notes, v.note, ...notes.map((n) => `From last order: ${n}`)].filter(Boolean).join('\n') },
      budgetCheck: undefined,
    };
    d.briefs.push(b);
    d.briefMakers.push({ id: newId('bm'), briefId: b.id, makerId: maker.id, rank: 1, reason: 'direct_reorder', reasonDetail: 'Reorder from My Book', status: 'sent', sentAt: nowIso(), createdAt: nowIso() });
    notify(d, { recipientProfileId: maker.id, event: 'reorder', title: `Reorder: ${b.title}`, body: `${designerName(d, o.designerId)} wants ${v.quantity} pcs again. Hold your last price or send a new quote.`, deepLink: `/request/${b.id}`, needsAction: true });
    return b.id;
  });
}

// ── Local demo: act as the maker (Phase 4 builds the real Partner app) ──────
export type DemoMakerAction =
  | { kind: 'quote'; briefId: T.ID; makerId: T.ID; pricePerPiece?: number }
  | { kind: 'decline'; briefId: T.ID; makerId: T.ID }
  | { kind: 'ask'; briefId: T.ID; makerId: T.ID }
  | { kind: 'confirm' | 'fabric_received' | 'start_sampling' | 'submit_sample' | 'start_production' | 'start_qc' | 'qc_passed' | 'dispatch' | 'delay' | 'deliver' | 'window_ends' | 'reply_problem'; orderId: T.ID };

/** Runs the maker's real command as that maker. Local mode only; clearly labelled in the UI. */
export async function demoActAsMaker(act: DemoMakerAction) {
  if (backendMode !== 'local') throw new AppError('Demo controls are only available with local demo data.', 'forbidden');
  return write((d) => {
    const makerId = 'makerId' in act ? act.makerId : d.orders.find((o) => o.id === act.orderId)?.makerId;
    const m = d.makerProfiles.find((x) => x.id === makerId);
    if (!m) throw new AppError('Maker not found.', 'not_found');
    const ma: Actor = { userId: m.userId ?? `demo_${m.id}`, profileId: m.id, kind: 'maker' };
    switch (act.kind) {
      case 'quote': {
        const b = d.briefs.find((x) => x.id === act.briefId)!;
        const per = rupees(act.pricePerPiece ?? (Math.round((m.priceMinPaise + m.priceMaxPaise) / 2 / 100) || 200));
        const sourcing = b.fabricSupply !== 'designer';
        return submitQuoteTx(d, ma, act.briefId, {
          pricePerPiecePaise: per, fabricCostPaise: sourcing ? rupees(110) * b.quantity : 0, sampleCostPaise: rupees(450), deliveryCostPaise: rupees(600), otherCharges: [],
          gstRatePct: 5, inclusions: [...STANDARD_INCLUSIONS.filter((i) => i !== 'Stitching' && (sourcing || i !== 'Fabric'))], exclusions: sourcing ? ['Stitching'] : ['Fabric', 'Stitching'],
          moq: Math.max(1, m.moq), leadTimeDays: m.leadTimeDays || 21, quantity: b.quantity, note: 'Demo quote generated with this maker’s usual prices.',
        });
      }
      case 'decline': return declineRequestTx(d, ma, act.briefId, 'No capacity this month (demo)');
      case 'ask': return askQuestionTx(d, ma, act.briefId, 'Will the fabric come pre-washed, or should we wash it?');
      case 'confirm': return confirmOrderTx(d, ma, act.orderId);
      case 'fabric_received': { const o = d.orders.find((x) => x.id === act.orderId)!; return makerProgressTx(d, ma, act.orderId, 'fabric_received', `${o.quantity} cut lengths counted. No stains or damage.`, { count: o.quantity }); }
      case 'start_sampling': return makerProgressTx(d, ma, act.orderId, 'start_sampling', 'Making the pre-production sample.');
      case 'submit_sample': return makerProgressTx(d, ma, act.orderId, 'submit_sample', 'Sample ready. Placement matches your sketch; the second colour is slightly deeper than your swatch.', { photos: ['tone:#2B3F7A', 'tone:#B0413E', 'tone:#E9DCC0'] });
      case 'start_production': return makerProgressTx(d, ma, act.orderId, 'start_production', 'Full run started. First colour on today.');
      case 'start_qc': return makerProgressTx(d, ma, act.orderId, 'start_qc', 'Checking every piece against the approved sample.');
      case 'qc_passed': return makerProgressTx(d, ma, act.orderId, 'qc_passed', 'All pieces checked and packed.', { photos: ['tone:#E9DCC0'] });
      case 'dispatch': { const o = d.orders.find((x) => x.id === act.orderId)!; return dispatchTx(d, ma, act.orderId, { carrier: 'Delhivery', number: `DLV${Math.floor(Math.random() * 1e6)}` }, o.quantity); }
      case 'delay': { const o = d.orders.find((x) => x.id === act.orderId)!; const due = new Date(o.revisedDueDate ?? o.dueDate ?? Date.now()).getTime(); return postDelayTx(d, ma, act.orderId, new Date(Math.max(due, Date.now()) + 2 * DAY).toISOString(), 'The indigo vat needed two more days to rest.'); }
      case 'deliver': {
        const o = d.orders.find((x) => x.id === act.orderId)!;
        o.status = nextStatus(o.status, 'mark_delivered', 'system'); o.deliveredAt = nowIso();
        o.inspectionDeadline = new Date(Date.now() + inspectionHours(o.quantity, d.settings) * 3600000).toISOString();
        update(d, o, 'threadline', 'system', `Delivered (courier confirmation). Inspection window: ${inspectionHours(o.quantity, d.settings)} hours.`);
        notify(d, { recipientProfileId: o.designerId, event: 'delivered', title: `${o.code} delivered`, body: 'Inspect the pieces. If you do nothing, the balance is released when the window ends.', deepLink: `/order/${o.id}`, needsAction: true });
        return;
      }
      case 'window_ends': return autoAcceptTx(d, d.orders.find((x) => x.id === act.orderId)!);
      case 'reply_problem': {
        const dsp = d.disputes.filter((x) => x.orderId === act.orderId && x.status === 'open')[0];
        if (!dsp) throw new AppError('No open problem on this order.', 'invalid');
        return makerDisputeReplyTx(d, ma, dsp.id, `Sorry. I will redo those ${dsp.piecesAffected} pieces at my cost and send them in 5 days.`);
      }
    }
  });
}

/** Which demo maker action makes sense next for an order (drives the demo panel). */
export function nextDemoActions(status: OrderStatus, o: Pick<T.Order, 'fabricBy' | 'kind'>, hasOpenProblem: boolean): { kind: DemoMakerAction['kind']; label: string }[] {
  switch (status) {
    case 'paid_protected': return [{ kind: 'confirm', label: 'Maker confirms the order' }];
    case 'confirmed': return o.kind === 'trial_sample' ? [{ kind: 'start_production', label: 'Maker starts making the trial' }] : o.fabricBy === 'designer' ? [] : [{ kind: 'start_sampling', label: 'Maker starts the sample' }];
    case 'fabric_in_transit': return [{ kind: 'fabric_received', label: 'Maker receives and counts fabric' }];
    case 'fabric_received': return o.kind === 'trial_sample' ? [{ kind: 'start_production', label: 'Maker starts making the trial' }] : [{ kind: 'start_sampling', label: 'Maker starts the sample' }];
    case 'sampling': case 'changes_requested': return [{ kind: 'submit_sample', label: 'Maker posts the sample photos' }];
    case 'sample_approved': return [{ kind: 'start_production', label: 'Maker starts the full run' }];
    case 'in_production': return [{ kind: 'start_qc', label: 'Maker starts quality check' }, { kind: 'delay', label: 'Maker posts a delay' }];
    case 'quality_check': return [{ kind: 'qc_passed', label: 'Maker packs and counts' }];
    case 'ready_to_send': return [{ kind: 'dispatch', label: 'Maker dispatches with tracking' }];
    case 'dispatched': return [{ kind: 'deliver', label: 'Courier delivers' }];
    case 'delivered': return [{ kind: 'window_ends', label: 'Inspection window ends (no complaint)' }];
    case 'problem_reported': return hasOpenProblem ? [{ kind: 'reply_problem', label: 'Maker replies with a fix' }] : [];
    default: return [];
  }
}
