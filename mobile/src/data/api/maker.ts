/**
 * Maker (Partner) side: onboarding and verification, requests and quotes, fulfilment, payments,
 * profile, posts and growth. Order and quote rules live in orders.ts transactions; this module
 * resolves the signed-in maker and calls them, so the Partner app and demo panel stay identical.
 */
import { z } from 'zod';
import { balances } from '@/domain/ledger';
import { whyReached } from '@/domain/matching';
import { rupees } from '@/domain/money';
import { statusMeta } from '@/domain/orderMachine';
import { quotePosition, quoteTotals, STANDARD_INCLUSIONS } from '@/domain/quotes';
import { buildNetwork, trustFor } from '@/domain/trust';
import type * as T from '@/domain/types';
import { DEV_OTP } from '../backend';
import type { DB } from '../local/store';
import { AppError, audit, newId, nowIso, read, requireKind, write, type Actor } from './core';
import { personOf } from './designer';
import {
  askQuestionTx, cannotTakeTx, confirmOrderTx, declineRequestTx, dispatchTx, makerDisputeReplyTx, makerProgressTx, postDelayTx, priceChangeTx, quoteSchema, submitQuoteTx,
} from './orders';

const me = (d: DB) => {
  const a = requireKind(d, 'maker');
  const m = d.makerProfiles.find((x) => x.id === a.profileId);
  if (!m) throw new AppError('Your maker page was not found.', 'not_found');
  return { a, m };
};
const withMaker = <R>(fn: (d: DB, a: Actor, m: T.MakerProfile) => R) => write((d) => { const { a, m } = me(d); return fn(d, a, m); });

// ── Onboarding, claim and verification ─────────────────────────────────────
export const makerProfileSchema = z.object({
  businessName: z.string().trim().min(2, 'Enter your business or unit name.').max(80),
  ownerName: z.string().trim().min(2, 'Enter your name.').max(80),
  businessType: z.enum(['weaver', 'dyer', 'printer', 'tailor', 'embroiderer', 'finisher', 'fabric_supplier', 'pattern_maker', 'unit']),
  crafts: z.array(z.string()).min(1, 'Pick at least one craft or service.'),
  services: z.array(z.string()).default([]),
  city: z.string().trim().min(2, 'Enter your city.'),
  area: z.string().trim().max(60).optional(),
  about: z.string().trim().max(800).optional(),
  moq: z.number().int().min(1, 'Enter your minimum order.'),
  leadTimeDays: z.number().int().min(1, 'Enter how many days you usually need.').max(365),
  priceMinPaise: z.number().int().positive('Enter your lowest usual price.'),
  priceMaxPaise: z.number().int().positive('Enter your highest usual price.'),
  priceUnit: z.enum(['pc', 'm']),
  monthlyCapacityPcs: z.number().int().min(1, 'Enter how many pieces you can take on in a month.'),
  fabricSourcing: z.enum(['none', 'on_spec', 'full']),
  languages: z.array(z.string()).default([]),
}).refine((v) => v.priceMaxPaise >= v.priceMinPaise, { message: 'Highest price must be at least the lowest.', path: ['priceMaxPaise'] });
export type MakerProfileInput = z.input<typeof makerProfileSchema>;

export const contactSchema = z.object({
  phone: z.string().transform((s) => s.replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, '')).refine((s) => s === '' || /^[6-9]\d{9}$/.test(s), 'Enter a 10-digit mobile number.').optional(),
  whatsapp: z.string().transform((s) => s.replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, '')).refine((s) => s === '' || /^[6-9]\d{9}$/.test(s), 'Enter a 10-digit WhatsApp number.').optional(),
  email: z.string().trim().email('Enter a valid email.').or(z.literal('')).optional(),
});

export async function getMakerSelf() {
  return read((d) => {
    const { a, m } = me(d);
    const user = d.users.find((u) => u.id === a.userId)!;
    return {
      maker: m, user,
      contact: d.makerContacts.find((c) => c.makerId === m.id),
      portfolio: d.portfolio.filter((p) => p.makerId === m.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
      documents: d.verificationDocuments.filter((x) => x.makerId === m.id),
      checks: d.verificationChecks.filter((x) => x.makerId === m.id),
      payout: d.payoutAccounts.filter((p) => p.makerId === m.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0],
      posts: d.posts.filter((p) => p.makerId === m.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
      vouches: d.vouches.filter((v) => v.makerId === m.id && v.status === 'active').map((v) => ({ vouch: v, by: personOf(d, v.voucherDesignerId) })),
      onboarded: !!user.onboardedAt,
    };
  });
}

/** Partial saves while onboarding; `finish` publishes the page with a New label (never Verified). */
export async function saveMakerProfile(input: Partial<MakerProfileInput>, contact?: z.input<typeof contactSchema>, finish = false) {
  return withMaker((d, a, m) => {
    const clean = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    if (finish) {
      const merged = { ...m, ...clean };
      const r = makerProfileSchema.safeParse(merged);
      if (!r.success) throw new AppError(r.error.issues[0]?.message ?? 'Some details are missing.', 'invalid');
      if (d.portfolio.filter((p) => p.makerId === m.id).length < 3) throw new AppError('Add at least 3 photos of your own work so designers can see it.', 'invalid');
      if (!d.payoutAccounts.some((p) => p.makerId === m.id)) throw new AppError('Add a UPI ID or bank account so we can pay you.', 'invalid');
    }
    const { verificationStatus: _v, ...safe } = clean as Partial<T.MakerProfile>; // never self-verify
    void _v;
    Object.assign(m, safe);
    if (contact) {
      const c = contactSchema.parse(contact);
      const row = d.makerContacts.find((x) => x.makerId === m.id) ?? (d.makerContacts.push({ makerId: m.id }), d.makerContacts[d.makerContacts.length - 1]);
      if (c.phone !== undefined) row.phone = c.phone ? `+91${c.phone}` : undefined;
      if (c.whatsapp !== undefined) row.whatsapp = c.whatsapp ? `+91${c.whatsapp}` : undefined;
      if (c.email !== undefined) row.email = c.email || undefined;
    }
    if (finish) {
      const u = d.users.find((x) => x.id === a.userId)!;
      u.onboardedAt = u.onboardedAt ?? nowIso();
      if (m.verificationStatus === 'unclaimed') m.verificationStatus = 'new';
      audit(d, { actorId: a.userId, action: 'maker.publish', entity: 'maker', entityId: m.id });
    }
  });
}

export async function addPortfolio(input: { uri: string; caption: string; kind?: 'photo' | 'video' }) {
  const caption = z.string().trim().min(2, 'Say what this piece is.').max(120).parse(input.caption);
  return withMaker((d, _a, m) => {
    d.portfolio.push({ id: newId('pf'), makerId: m.id, mediaUri: input.uri, kind: input.kind ?? 'photo', caption, madeWithTags: [], createdAt: nowIso() });
  });
}
export async function removePortfolio(id: T.ID) {
  return withMaker((d, _a, m) => {
    const p = d.portfolio.find((x) => x.id === id);
    if (!p || p.makerId !== m.id) throw new AppError('That photo is not on your page.', 'forbidden');
    d.portfolio = d.portfolio.filter((x) => x.id !== id);
  });
}

/** Unclaimed pages a designer created for this phone number (IA flow 11 → maker claims, starts New). */
export async function claimablePages() {
  return read((d) => {
    const u = d.users.find((x) => x.id === d.session.userId);
    if (!u) return [];
    return d.makerContacts
      .filter((c) => c.phone === u.phone)
      .map((c) => d.makerProfiles.find((m) => m.id === c.makerId && m.verificationStatus === 'unclaimed'))
      .filter((m): m is T.MakerProfile => !!m)
      .map((m) => ({ maker: m, vouches: d.vouches.filter((v) => v.makerId === m.id && v.status === 'active').map((v) => ({ line: v.line, by: personOf(d, v.voucherDesignerId) })) }));
  });
}

export async function claimPage(makerId: T.ID) {
  return write((d) => {
    const u = d.users.find((x) => x.id === d.session.userId);
    if (!u) throw new AppError('Your session has ended. Log in again.', 'unauthenticated');
    const m = d.makerProfiles.find((x) => x.id === makerId);
    const c = d.makerContacts.find((x) => x.makerId === makerId);
    if (!m || m.verificationStatus !== 'unclaimed') throw new AppError('This page is not available to claim.', 'invalid');
    if (!c || c.phone !== u.phone) throw new AppError('This page was set up for a different phone number.', 'forbidden');
    m.userId = u.id; m.verificationStatus = 'new'; m.ownerName = m.ownerName || u.fullName;
    // A placeholder maker profile created at role selection is replaced by the claimed page.
    d.makerProfiles = d.makerProfiles.filter((x) => !(x.userId === u.id && x.id !== m.id && !x.businessName));
    u.activeProfileId = m.id; u.activeProfileKind = 'maker';
    audit(d, { actorId: u.id, action: 'maker.claim', entity: 'maker', entityId: m.id });
  });
}

export async function uploadDocument(input: { docType: T.VerificationDocument['docType']; uri: string; fileName: string; size?: number }) {
  if ((input.size ?? 0) > 10 * 1024 * 1024) throw new AppError('Use a PDF or photo under 10 MB.', 'too_large');
  return withMaker((d, a, m) => {
    d.verificationDocuments = d.verificationDocuments.filter((x) => !(x.makerId === m.id && x.docType === input.docType && x.status !== 'accepted'));
    // Stored privately: only you and the Threadline team can open it.
    d.verificationDocuments.push({ id: newId('vd'), makerId: m.id, docType: input.docType, storagePath: `verification-docs/${m.id}/${input.fileName}`, fileName: input.fileName, status: 'submitted', createdAt: nowIso() });
    const has = (t: string) => d.verificationDocuments.some((x) => x.makerId === m.id && x.docType === t && x.status !== 'rejected');
    if (m.verificationStatus === 'new' && has('id') && has('business_proof')) m.verificationStatus = 'pending';
    audit(d, { actorId: a.userId, action: 'verification.upload', entity: 'maker', entityId: m.id, after: { docType: input.docType } });
  });
}

export const payoutSchema = z.discriminatedUnion('method', [
  z.object({ method: z.literal('upi'), upiId: z.string().trim().regex(/^[\w.-]{2,}@[a-z]{2,}$/i, 'Enter a UPI ID like name@okbank.'), nameOnAccount: z.string().trim().min(2, 'Enter the name on the account.') }),
  z.object({ method: z.literal('bank'), accountNumber: z.string().trim().regex(/^\d{9,18}$/, 'Enter the account number (9 to 18 digits).'), ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter the IFSC, like SBIN0001234.'), nameOnAccount: z.string().trim().min(2, 'Enter the name on the account.') }),
]);

/** Changing an existing payout account needs a fresh one-time code (shared phones, see Edge cases). */
export async function setPayoutAccount(input: z.input<typeof payoutSchema>, otp?: string) {
  const v = payoutSchema.parse(input);
  return withMaker((d, a, m) => {
    const existing = d.payoutAccounts.some((p) => p.makerId === m.id);
    if (existing && otp !== DEV_OTP) throw new AppError(otp ? 'That code is not right.' : 'Enter the code we sent to your phone to change where you are paid.', 'otp_required');
    const u = d.users.find((x) => x.id === a.userId)!;
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
    const nameMatch = [u.fullName, m.ownerName ?? ''].some((n) => n && (norm(n).includes(norm(v.nameOnAccount).slice(0, 5)) || norm(v.nameOnAccount).includes(norm(n).slice(0, 5))));
    d.payoutAccounts.push({
      id: newId('pa'), makerId: m.id, method: v.method, upiId: v.method === 'upi' ? v.upiId : undefined,
      accountLast4: v.method === 'bank' ? v.accountNumber.slice(-4) : undefined, ifsc: v.method === 'bank' ? v.ifsc : undefined, // full number never stored in the app
      nameOnAccount: v.nameOnAccount, nameMatch, verified: false, createdAt: nowIso(),
    });
    audit(d, { actorId: a.userId, action: 'payout.set', entity: 'maker', entityId: m.id, after: { method: v.method, nameMatch } });
    return { nameMatch };
  });
}

// ── Requests ───────────────────────────────────────────────────────────────
export type RequestTab = 'new' | 'asked' | 'quoted' | 'won' | 'lost';

function requestRow(d: DB, m: T.MakerProfile, bm: T.BriefMaker) {
  const b = d.briefs.find((x) => x.id === bm.briefId)!;
  const myQuote = d.quotes.filter((q) => q.briefId === b.id && q.makerId === m.id && q.status !== 'withdrawn').sort((x, y) => y.version - x.version)[0];
  const order = d.orders.find((o) => o.briefId === b.id && o.kind !== 'trial_sample' && o.status !== 'cancelled');
  const won = !!order && order.makerId === m.id;
  const lost = !won && (!!order || myQuote?.status === 'not_chosen' || b.status === 'expired');
  let position: { rank: number; of: number } | undefined;
  if (lost && myQuote) {
    const all = d.quotes.filter((q) => q.briefId === b.id && q.status !== 'withdrawn' && q.isComplete).map((q) => q.landedPerPiecePaise);
    position = quotePosition(myQuote.landedPerPiecePaise, all);
  }
  const tab: RequestTab = won ? 'won' : lost ? 'lost' : myQuote ? 'quoted' : bm.status === 'asked' ? 'asked' : 'new';
  return { bm, brief: b, designer: personOf(d, b.designerId), myQuote, order: won ? order : undefined, tab, position };
}

export async function listRequests() {
  return read((d) => {
    const { m } = me(d);
    return d.briefMakers
      .filter((x) => x.makerId === m.id && x.status !== 'shortlisted' && x.status !== 'removed' && x.status !== 'declined')
      .map((bm) => requestRow(d, m, bm))
      .sort((x, y) => (y.bm.sentAt ?? '').localeCompare(x.bm.sentAt ?? ''));
  });
}

export async function getRequest(briefId: T.ID) {
  return read((d) => {
    const { m } = me(d);
    const bm = d.briefMakers.find((x) => x.briefId === briefId && x.makerId === m.id);
    if (!bm || bm.status === 'shortlisted') throw new AppError('This request was not sent to you.', 'forbidden');
    const row = requestRow(d, m, bm);
    const b = row.brief;
    const designer = d.designerProfiles.find((p) => p.id === b.designerId)!;
    // How this designer is connected to you, from real vouches only.
    const net = buildNetwork(designer.id, d.circleMembers);
    const trust = trustFor(m, d.vouches, net);
    const connection = trust.fromPeople.filter((v) => v.voucherDesignerId !== designer.id).map((v) => personOf(d, v.voucherDesignerId).name);
    const parentOrder = b.parentOrderId ? d.orders.find((o) => o.id === b.parentOrderId) : undefined;
    return {
      ...row,
      designerProfile: designer,
      connection: trust.myVouch ? `${designer.displayName} vouched for you.` : connection.length ? `In ${connection[0]}’s circle. ${connection[0]} vouched for you.` : undefined,
      why: whyReached(m, b, trust),
      attachments: d.briefAttachments.filter((x) => x.briefId === b.id),
      questions: d.briefQuestions.filter((q) => q.briefId === b.id && q.makerId === m.id),
      parentQuote: parentOrder ? d.quotes.find((q) => q.id === parentOrder.quoteId) : undefined,
      maker: m,
      settings: d.settings,
    };
  });
}

/** Marks a request opened once (shown to the designer as "Opened your brief"). Never called from a query. */
export async function markRequestOpened(briefId: T.ID) {
  return withMaker((d, _a, m) => {
    const bm = d.briefMakers.find((x) => x.briefId === briefId && x.makerId === m.id);
    if (bm && bm.status === 'sent') bm.status = 'opened';
  });
}

export async function submitQuote(briefId: T.ID, input: z.input<typeof quoteSchema>) {
  return withMaker((d, a) => submitQuoteTx(d, a, briefId, input));
}

/** "Accept at her budget": a full structured quote whose landed price matches the designer's target. */
export async function budgetQuoteDraft(briefId: T.ID) {
  return read((d) => {
    const { m } = me(d);
    const b = d.briefs.find((x) => x.id === briefId);
    if (!b?.targetPricePaise) throw new AppError('This brief has no target price to accept.', 'invalid');
    const gst = 5;
    // Whole rupees per piece, at or just under her budget once GST is added.
    const per = Math.floor(b.targetPricePaise / (1 + gst / 100) / 100) * 100;
    const draft = {
      pricePerPiecePaise: per, fabricCostPaise: 0, sampleCostPaise: 0, deliveryCostPaise: 0, otherCharges: [], gstRatePct: gst,
      inclusions: [...STANDARD_INCLUSIONS.filter((i) => (b.fabricSupply === 'designer' ? i !== 'Fabric' : true) && i !== 'Stitching')],
      exclusions: b.fabricSupply === 'designer' ? ['Fabric', 'Stitching'] : ['Stitching'], moq: m.moq || 1, leadTimeDays: m.leadTimeDays || 21, quantity: b.quantity,
    };
    return { draft, totals: quoteTotals(draft, b.quantity) };
  });
}

export async function declineRequest(briefId: T.ID, reason: string) {
  const r = z.string().trim().min(2, 'Pick a reason. The designer never sees it.').parse(reason);
  return withMaker((d, a) => declineRequestTx(d, a, briefId, r));
}

export async function askQuestion(briefId: T.ID, question: string) {
  return withMaker((d, a) => askQuestionTx(d, a, briefId, question));
}

// ── Orders ─────────────────────────────────────────────────────────────────
export async function listMakerOrders() {
  return read((d) => {
    const { m } = me(d);
    return d.orders.filter((o) => o.makerId === m.id).sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)).map((o) => ({
      order: o, brief: d.briefs.find((b) => b.id === o.briefId)!, designer: personOf(d, o.designerId), meta: statusMeta[o.status],
      myTurn: statusMeta[o.status].turn === 'maker' || (!!d.disputes.find((x) => x.orderId === o.id && x.status === 'open')) || d.changeRequests.some((c) => c.orderId === o.id && c.status === 'requested'),
      held: balances(d.transactions.filter((t) => t.orderId === o.id)).held,
    }));
  });
}

type ProgressEvent = Parameters<typeof makerProgressTx>[3];
export const makerOrder = {
  confirm: (id: T.ID) => withMaker((d, a) => confirmOrderTx(d, a, id)),
  cannotTake: (id: T.ID, reason: string) => withMaker((d, a) => cannotTakeTx(d, a, id, z.string().trim().min(3, 'Say why, briefly.').parse(reason))),
  progress: (id: T.ID, event: ProgressEvent, note: string, extra: { count?: number; photos?: string[] } = {}) => withMaker((d, a) => makerProgressTx(d, a, id, event, note, extra)),
  /** A stage update with photos that does not change the status (e.g. "40 of 100 printed"). */
  update: (id: T.ID, note: string, photos: string[]) => withMaker((d, a, m) => {
    const o = d.orders.find((x) => x.id === id);
    if (!o || o.makerId !== m.id) throw new AppError('This order is not yours.', 'forbidden');
    if (['closed', 'cancelled', 'reviewed', 'accepted'].includes(o.status)) throw new AppError('This order is finished.', 'locked');
    const text = z.string().trim().min(3, 'Write a short update.').max(800).parse(note);
    d.stageUpdates.push({ id: newId('su'), orderId: o.id, authorProfileId: m.id, authorKind: 'maker', stage: o.status, kind: 'progress', note: text, photos, createdAt: nowIso() });
    o.updatedAt = nowIso();
    d.notifications.push({ id: newId('n'), recipientProfileId: o.designerId, event: 'stage', title: `${o.code}: update from ${m.businessName}`, body: text.slice(0, 120), deepLink: `/order/${o.id}`, needsAction: false, createdAt: nowIso() });
  }),
  delay: (id: T.ID, newDate: string, reason: string) => withMaker((d, a) => postDelayTx(d, a, id, newDate, reason)),
  dispatch: (id: T.ID, tracking: { carrier: string; number: string }, count: number) => withMaker((d, a) => dispatchTx(d, a, id, tracking, count)),
  replyProblem: (disputeId: T.ID, offer: string) => withMaker((d, a) => makerDisputeReplyTx(d, a, disputeId, offer)),
  priceChange: (changeId: T.ID, rupeesAmount: number, newDueDate?: string) => withMaker((d, a) => priceChangeTx(d, a, changeId, rupees(rupeesAmount), newDueDate)),
};

// ── Payments ───────────────────────────────────────────────────────────────
export async function makerPayments() {
  return read((d) => {
    const { m } = me(d);
    const orders = d.orders.filter((o) => o.makerId === m.id);
    const txns = d.transactions.filter((t) => orders.some((o) => o.id === t.orderId) && t.type !== 'fee');
    const active = orders.filter((o) => !['closed', 'cancelled', 'reviewed', 'part_refunded', 'maker_not_confirmed', 'declined_by_maker'].includes(o.status));
    const sum = (types: T.TxnType[]) => txns.filter((t) => types.includes(t.type)).reduce((a, t) => a + t.amountPaise, 0);
    const heldActive = active.reduce((a, o) => a + balances(d.transactions.filter((t) => t.orderId === o.id)).held, 0);
    const frozen = active.reduce((a, o) => a + balances(d.transactions.filter((t) => t.orderId === o.id)).frozen, 0);
    const payouts = d.payouts.filter((p) => p.makerId === m.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    const released = sum(['release_advance', 'release_sample', 'release_delivery', 'release_prorata']);
    const now = Date.now();
    return {
      totals: {
        earned: released,
        advanceReceived: sum(['release_advance']),
        balanceDue: heldActive,
        frozen,
        paidOut: payouts.filter((p) => p.status === 'paid' || new Date(p.slaDueAt).getTime() < now).reduce((a, p) => a + p.amountPaise, 0),
        onTheWay: payouts.filter((p) => p.status === 'scheduled' && new Date(p.slaDueAt).getTime() >= now).reduce((a, p) => a + p.amountPaise, 0),
      },
      payouts: payouts.map((p) => ({ payout: p, order: orders.find((o) => o.id === p.orderId)!, txn: txns.find((t) => t.id === p.transactionId), arrived: p.status === 'paid' || new Date(p.slaDueAt).getTime() < now })),
      transactions: txns.sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((t) => ({ txn: t, order: orders.find((o) => o.id === t.orderId)! })),
      upcoming: active.map((o) => ({ order: o, brief: d.briefs.find((b) => b.id === o.briefId)!, held: balances(d.transactions.filter((t) => t.orderId === o.id)).held, next: statusMeta[o.status].label })),
      account: d.payoutAccounts.filter((p) => p.makerId === m.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0],
      slaHours: d.settings.payoutSlaHours,
    };
  });
}

// ── Profile, posts and growth ──────────────────────────────────────────────
export const postSchema = z.object({
  kind: z.enum(['product', 'swatch', 'process_video', 'work']),
  title: z.string().trim().min(3, 'Say what it is.').max(80),
  caption: z.string().trim().max(400).optional(),
  fromPricePaise: z.number().int().positive().optional(),
  moq: z.number().int().positive().optional(),
  madeWithTags: z.array(z.string()).default([]),
  mediaUri: z.string().optional(),
});

export async function createPost(input: z.input<typeof postSchema>) {
  const v = postSchema.parse(input);
  return withMaker((d, _a, m) => {
    if (!v.mediaUri) throw new AppError('Add a photo or video of your own work.', 'invalid');
    const p: T.Post = { id: newId('post'), makerId: m.id, kind: v.kind, title: v.title, caption: v.caption, mediaUri: v.mediaUri, fromPricePaise: v.fromPricePaise, moq: v.moq, madeWithTags: v.madeWithTags, isSponsored: false, createdAt: nowIso(), tone: m.coverTone };
    d.posts.push(p);
    // Reaches followers (and their Circle Pulse); never placed in vouched shortlists.
    d.follows.filter((f) => f.targetType === 'maker' && f.targetId === m.id).forEach((f) =>
      d.notifications.push({ id: newId('n'), recipientProfileId: f.followerProfileId, event: 'new_post', title: `New from ${m.businessName}`, body: v.title, deepLink: '/circles', needsAction: false, createdAt: nowIso() }));
    return p;
  });
}

export async function deletePost(id: T.ID) {
  return withMaker((d, _a, m) => {
    const p = d.posts.find((x) => x.id === id);
    if (!p || p.makerId !== m.id) throw new AppError('That post is not yours.', 'forbidden');
    d.posts = d.posts.filter((x) => x.id !== id);
  });
}

export async function growthStats() {
  return read((d) => {
    const { m } = me(d);
    const reqs = d.briefMakers.filter((x) => x.makerId === m.id && x.status !== 'shortlisted');
    const quotes = d.quotes.filter((q) => q.makerId === m.id && q.status !== 'withdrawn');
    const won = d.orders.filter((o) => o.makerId === m.id && o.kind !== 'trial_sample');
    const views = d.recentViews.filter((r) => r.makerId === m.id).length;
    const photos = d.portfolio.filter((p) => p.makerId === m.id).length;
    const posts = d.posts.filter((p) => p.makerId === m.id);
    const followers = d.follows.filter((f) => f.targetType === 'maker' && f.targetId === m.id).length;
    const tips: { icon: 'photo_camera' | 'schedule' | 'verified' | 'campaign' | 'edit'; text: string }[] = [];
    if (photos < 5) tips.push({ icon: 'photo_camera', text: `Add ${5 - photos} more ${5 - photos === 1 ? 'photo' : 'photos'} of your own work. Pages with 5 or more get more requests.` });
    if (!m.about) tips.push({ icon: 'edit', text: 'Write two lines about your unit: what you do best and who you like working with.' });
    if (m.verificationStatus !== 'verified') tips.push({ icon: 'verified', text: 'Finish verification. Verified makers rank higher in matching and Discover.' });
    if ((m.responseTimeHrs ?? 24) > 12) tips.push({ icon: 'schedule', text: 'Reply within a day. Makers who reply fast win more quotes.' });
    if (!posts.some((p) => Date.now() - new Date(p.createdAt).getTime() < 7 * 86400000)) tips.push({ icon: 'campaign', text: 'Post a swatch or a process video this week. It reaches your followers and their Circle Pulse.' });
    return {
      maker: m,
      stats: { views, requests: reqs.length, quotes: quotes.length, won: won.length, completed: won.filter((o) => ['closed', 'reviewed', 'accepted'].includes(o.status)).length, followers, vouches: d.vouches.filter((v) => v.makerId === m.id && v.status === 'active').length, rating: m.ratingAvg },
      tips,
      wellRated: (m.ratingAvg ?? 0) >= 4.5 && m.ordersCompleted >= 3,
      promotionsEnabled: d.settings.features.promotions,
    };
  });
}

/** Public maker page (IA Web 1): no login, no contacts, no private fields. */
export async function publicMaker(slug: string) {
  return read((d) => {
    const m = d.makerProfiles.find((x) => x.slug === slug || x.id === slug);
    if (!m || m.verificationStatus === 'suspended') throw new AppError('This maker page does not exist.', 'not_found');
    const vouches = d.vouches.filter((v) => v.makerId === m.id && v.status === 'active');
    return {
      maker: m,
      vouches: vouches.map((v) => ({ vouch: v, by: personOf(d, v.voucherDesignerId), qty: v.orderId ? d.orders.find((o) => o.id === v.orderId)?.acceptedQuantity : undefined })),
      orderBacked: vouches.filter((v) => v.kind === 'order_backed').length,
      portfolio: d.portfolio.filter((p) => p.makerId === m.id),
      free: m.monthlyCapacityPcs - m.capacityCommittedPcs,
      signedIn: !!d.session.userId,
    };
  });
}
