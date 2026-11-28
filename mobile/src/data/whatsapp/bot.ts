/**
 * The Threadline WhatsApp assistant for makers. Makers do not use an app: requests, order steps,
 * payments and messages arrive on WhatsApp, and they reply with buttons, numbers, text and photos.
 *
 * Every action calls the same commands as the rest of Threadline (quotes, order state machine,
 * ledger), so the rules are identical. The engine only depends on messages in and messages out;
 * the WhatsApp Business Cloud API webhook can drive it unchanged (see model.ts → toCloudApi).
 */
import { z } from 'zod';
import { BUSINESS_TYPES, CRAFTS } from '@/domain/catalog';
import { formatINR, rupees } from '@/domain/money';
import { statusMeta } from '@/domain/orderMachine';
import { quoteTotals, STANDARD_INCLUSIONS } from '@/domain/quotes';
import type * as T from '@/domain/types';
import { formatDate, timeLeft } from '@/lib/format';
import { publicUrl } from '@/lib/publicUrl';
import { backendMode, DEV_OTP } from '../backend';
import { chooseRole, getSession } from '../api/auth';
import { AppError, audit, newId, nowIso, read, write } from '../api/core';
import * as M from '../api/maker';
import { sendMessage } from '../api/messages';
import { choices, text, type Out } from './model';
import { CAN_DELAY, orderMoney, orderNext, pushOut } from './outbound';

export interface WaInput { text?: string; payload?: string; title?: string; photos?: string[] }

const DECLINE = ['No capacity this month', 'Not my craft', 'Quantity too small', 'Deadline too tight', 'Budget too low', 'Other'];
const DELAY_DAYS = [2, 3, 5, 7, 10];
const ACTIVE_DONE: T.Order['status'][] = ['closed', 'cancelled', 'reviewed', 'accepted', 'maker_not_confirmed', 'declined_by_maker', 'part_refunded'];
const GREET = /^(hi+|hello|hey|hii+|menu|start|namaste|namaskar|help)$/;

// ── Reading the chat ───────────────────────────────────────────────────────
export async function waThread() {
  return read((d) => {
    const user = d.users.find((u) => u.id === d.session.userId);
    if (!user) throw new AppError('Your session has ended. Log in again.', 'unauthenticated');
    const maker = d.makerProfiles.find((m) => m.id === user.activeProfileId && m.userId === user.id) ?? d.makerProfiles.find((m) => m.userId === user.id);
    return { user, maker, messages: d.waMessages.filter((m) => m.userId === user.id), flow: d.waSessions.find((s) => s.userId === user.id)?.flow };
  });
}

const getFlow = (uid: T.ID) => read((d) => d.waSessions.find((s) => s.userId === uid)?.flow);
const setFlow = (uid: T.ID, flow?: T.WaFlow) =>
  write((d) => {
    let s = d.waSessions.find((x) => x.userId === uid);
    if (!s) { s = { userId: uid, updatedAt: nowIso() }; d.waSessions.push(s); }
    s.flow = flow;
    s.updatedAt = nowIso();
  });
const flowOf = (kind: string, step: string, data: Record<string, unknown> = {}): T.WaFlow => ({ kind, step, data });

const errText = (e: unknown) =>
  e instanceof z.ZodError ? e.issues[0]?.message ?? 'That did not look right. Try again.' : e instanceof AppError ? e.message : 'Something went wrong on our side. Try again, or type *menu*.';

/** Opens the chat for someone new: the assistant speaks first. Does nothing if the chat has started. */
export async function waStart() {
  const { user, messages } = await waThread();
  if (messages.length) return;
  let out: Out[];
  try { out = await respond(user.id, { text: 'hi' }); } catch (e) { out = [text(errText(e))]; }
  await write((d) => out.forEach((m) => pushOut(d, user.id, m)));
}

/** A message from the maker: a tap on a button or list row, text, or photos. */
export async function waSend(input: WaInput) {
  const uid = await read((d) => d.session.userId);
  if (!uid) throw new AppError('Your session has ended. Log in again.', 'unauthenticated');
  const body = (input.title ?? input.text ?? '').trim();
  if (!body && !input.photos?.length) throw new AppError('Type a message.', 'invalid');
  await write((d) => d.waMessages.push({ id: newId('wa'), userId: uid, dir: 'in', text: body, images: input.photos?.length ? input.photos : undefined, payload: input.payload, createdAt: nowIso() }));
  let out: Out[];
  try { out = await respond(uid, input); } catch (e) { out = [text(errText(e))]; }
  await write((d) => out.forEach((m) => pushOut(d, uid, m)));
}

// ── Routing ────────────────────────────────────────────────────────────────
async function respond(uid: T.ID, inp: WaInput): Promise<Out[]> {
  const t = (inp.text ?? '').trim();
  const low = t.toLowerCase();
  const p = inp.payload;
  const s = await getSession();
  if (!s) throw new AppError('Your session has ended. Log in again.', 'unauthenticated');
  const maker = s.activeMaker ?? s.makers[0];
  const flow = await getFlow(uid);

  if (!maker || !s.user.onboardedAt) return onboarding(uid, flow, inp, !!maker);
  if (!p && /^(cancel|stop)$/.test(low)) { await setFlow(uid); return [text('Stopped. Nothing was sent.'), await menu()]; }
  if (p?.startsWith('f:')) {
    if (flow) return continueFlow(uid, flow, inp, p.slice(2));
    return [text('That question has closed.'), await menu()];
  }
  if (p) { await setFlow(uid); return onPayload(uid, p); }
  if (GREET.test(low) && !inp.photos?.length) { await setFlow(uid); return [await menu(`Namaste ${maker.ownerName?.split(' ')[0] ?? ''} 👋\n`)]; }
  if (flow) return continueFlow(uid, flow, inp);
  return loose(uid, inp);
}

async function menu(greet = ''): Promise<Out> {
  const [reqs, orders] = await Promise.all([M.listRequests(), M.listMakerOrders()]);
  const open = reqs.filter((r) => r.tab === 'new' || r.tab === 'asked').length;
  const turn = orders.filter((o) => o.myTurn && !ACTIVE_DONE.includes(o.order.status)).length;
  return choices(`${greet}What would you like to do?\n${open} new ${open === 1 ? 'request' : 'requests'} · ${turn} ${turn === 1 ? 'order needs' : 'orders need'} you`, [
    { id: 'm:req', title: 'Requests', description: `${open} waiting for your quote` },
    { id: 'm:ord', title: 'Orders', description: turn ? `${turn} need you now` : 'Your orders and their next step' },
    { id: 'm:pay', title: 'Payments', description: 'What you have earned and what is coming' },
    { id: 'm:post', title: 'Post new work', description: 'Reaches designers who follow you' },
    { id: 'm:page', title: 'Your Threadline page', description: 'Link, stats and verification' },
    { id: 'm:help', title: 'Ask the Threadline team', description: 'A question about an order or payment' },
  ], 'Menu');
}

async function myOrder(oid: T.ID) {
  const row = (await M.listMakerOrders()).find((x) => x.order.id === oid);
  if (!row) throw new AppError('This order is not yours.', 'forbidden');
  return row;
}
const nextFor = (oid: T.ID) => read((d) => orderNext(d, d.orders.find((o) => o.id === oid)!));

/** Runs an order step only when the order is still at that step; otherwise says where it is. */
async function step(oid: T.ID, allowed: T.Order['status'][], run: (row: Awaited<ReturnType<typeof myOrder>>) => Promise<Out[]>): Promise<Out[]> {
  const row = await myOrder(oid);
  if (!allowed.includes(row.order.status)) return [text(`${row.order.code} has moved on: it is now *${statusMeta[row.order.status].label}*.`), await nextFor(oid)];
  return run(row);
}

async function onPayload(uid: T.ID, p: string): Promise<Out[]> {
  const [k, id] = [p.slice(0, p.indexOf(':') < 0 ? p.length : p.indexOf(':')), p.slice(p.indexOf(':') + 1)];
  switch (k) {
    case 'menu': return [await menu()];
    case 'm': return menuItem(uid, id);
    case 'r': return [await requestCard(id)];
    case 'q': return startQuote(uid, id);
    case 'b': {
      const req = await M.getRequest(id);
      const { draft } = await M.budgetQuoteDraft(id);
      const data: QuoteData = { bid: id, qty: req.brief.quantity, name: req.designer.name, target: req.brief.targetPricePaise, sourcing: req.brief.fabricSupply !== 'designer', fabInc: req.brief.fabricSupply !== 'designer',
        price: draft.pricePerPiecePaise / 100, fabric: 0, sample: 0, delivery: 0, gst: draft.gstRatePct, days: draft.leadTimeDays, moq: draft.moq };
      await setFlow(uid, flowOf('quote', 'review', data as unknown as Record<string, unknown>));
      return [text(`Filled in at ${req.designer.name}’s budget of ${formatINR(req.brief.targetPricePaise ?? 0)}/pc landed. Check every line before you send.`), quoteReview(data)];
    }
    case 'rx': return [choices('What would you like to do?', [{ id: `ask:${id}`, title: 'Ask a question' }, { id: `dec:${id}`, title: 'Not for me' }])];
    case 'ask': {
      const req = await M.getRequest(id);
      await setFlow(uid, flowOf('ask', 'q', { bid: id, name: req.designer.name }));
      return [text(`Type your question for ${req.designer.name}. The answer comes back here.`)];
    }
    case 'dec': {
      await M.getRequest(id);
      await setFlow(uid, flowOf('decline', 'reason', { bid: id }));
      return [choices('Why are you passing on this one? The designer is never told; this only helps us send you better-fitting requests.', DECLINE.map((r, i) => ({ id: `f:${i}`, title: r })), 'Pick a reason')];
    }
    case 'o': {
      const row = await myOrder(id);
      const o = row.order;
      const details = text(`*${o.code}* · ${row.brief.title}\nFor ${row.designer.name}${row.designer.detail ? `, ${row.designer.detail}` : ''}\n${o.quantity} pcs · due ${formatDate(o.revisedDueDate ?? o.dueDate)}\nNow: *${row.meta.label}*\n\n${await read((d) => orderMoney(d, o))}`);
      return [details, await nextFor(id)];
    }
    case 'oc': return step(id, ['paid_protected'], async () => { await M.makerOrder.confirm(id); return [text('Order confirmed ✓'), await nextFor(id)]; });
    case 'ox': return step(id, ['paid_protected'], async (row) => { await setFlow(uid, flowOf('cannot', 'why', { oid: id })); return [text(`Tell ${row.designer.name} why, in a line. They get a full refund and pick another quote. Turning down booked orders affects your reliability.\nType *cancel* to keep the order.`)]; });
    case 'of': return step(id, ['confirmed', 'fabric_in_transit'], async (row) => { await setFlow(uid, flowOf('fabric', 'count', { oid: id, qty: row.order.quantity })); return [choices(`How many pieces or lengths of fabric did you count? The order is ${row.order.quantity}.`, [{ id: `f:${row.order.quantity}`, title: `All ${row.order.quantity}` }])]; });
    case 'os': return step(id, ['confirmed', 'fabric_received'], async (row) => {
      await M.makerOrder.progress(id, row.order.kind === 'trial_sample' ? 'start_production' : 'start_sampling', '');
      return [text('Marked as started ✓'), await nextFor(id)];
    });
    case 'osp': return step(id, ['sampling', 'changes_requested'], async () => { await setFlow(uid, flowOf('sample', 'photos', { oid: id, photos: [], note: '' })); return [text('Send photos of the sample: the full piece, a close-up, and next to the swatch. Add a note in a message if something differs.')]; });
    case 'orun': return step(id, ['sample_approved'], async () => { await M.makerOrder.progress(id, 'start_production', 'Full run started.'); return [text('Full run started ✓'), await nextFor(id)]; });
    case 'ou': return step(id, ['in_production', 'quality_check', 'sampling', 'fabric_received'], async () => { await setFlow(uid, flowOf('update', 'content', { oid: id, photos: [], note: '' })); return [text('Send a photo and a line about where things are, e.g. “40 of 80 printed”.')]; });
    case 'oq': return step(id, ['in_production'], async () => { await M.makerOrder.progress(id, 'start_qc', 'Checking every piece against the approved sample.'); return [text('Quality check started ✓'), await nextFor(id)]; });
    case 'opk': return step(id, ['quality_check'], async (row) => { await setFlow(uid, flowOf('pack', 'count', { oid: id, qty: row.order.quantity })); return [choices(`How many pieces passed and are packed? The order is ${row.order.quantity}.`, [{ id: `f:${row.order.quantity}`, title: `All ${row.order.quantity}` }])]; });
    case 'od': return step(id, ['ready_to_send'], async () => { await setFlow(uid, flowOf('dispatch', 'carrier', { oid: id })); return [choices('Which courier?', [{ id: 'f:Delhivery', title: 'Delhivery' }, { id: 'f:DTDC', title: 'DTDC' }, { id: 'f:India Post', title: 'India Post' }])]; });
    case 'ol': return step(id, CAN_DELAY, async (row) => {
      if (row.order.pendingDelay) return [text('You already posted a new date. Waiting for the designer to accept it.')];
      await setFlow(uid, flowOf('late', 'days', { oid: id }));
      return [choices(`Due ${formatDate(row.order.revisedDueDate ?? row.order.dueDate)}. Telling ${row.designer.name} before the date protects your rating. How many more days do you need?`, DELAY_DAYS.map((n) => ({ id: `f:${n}`, title: `${n} days` })), 'Pick days')];
    });
    case 'opr': {
      const row = await myOrder(id);
      const dsp = await read((d) => d.disputes.find((x) => x.orderId === id && x.status === 'open'));
      if (!dsp) return [text('There is no open problem on this order.'), await nextFor(id)];
      await setFlow(uid, flowOf('problem', 'offer', { oid: id, did: dsp.id }));
      return [text(`Reply to ${row.designer.name} with your fix, e.g. “I will reprint those pieces at my cost and send them in 5 days.”`)];
    }
    case 'och': {
      await myOrder(id);
      const c = await read((d) => d.changeRequests.find((x) => x.orderId === id && x.status === 'requested'));
      if (!c) return [text('There is no change waiting for your price.'), await nextFor(id)];
      await setFlow(uid, flowOf('price', 'amount', { oid: id, cid: c.id }));
      return [choices(`“${c.description}”\nWhat is the extra cost, in ₹? It is added to protected payment and released with the final part.`, [{ id: 'f:0', title: 'No extra cost' }])];
    }
    case 'chat': {
      const c = await read((d) => d.conversations.find((x) => x.id === id));
      const name = await read((d) => d.designerProfiles.find((x) => x.id === c?.designerId)?.displayName ?? 'the designer');
      await setFlow(uid, flowOf('chat', 'msg', { cid: id, name }));
      return [text(`Type your reply to ${name}.`)];
    }
    case 'pg': return menuItem(uid, id === 'verify' ? 'verify' : id === 'photos' ? 'photos' : 'page');
    case 'pay': { await setFlow(uid, flowOf('payout', 'upi', {})); return [text('Reply with the new UPI ID, like name@okbank. Changing where you are paid needs a one-time code.')]; }
    default: return [text('I did not catch that.'), await menu()];
  }
}

async function menuItem(uid: T.ID, item: string): Promise<Out[]> {
  switch (item) {
    case 'req': {
      const reqs = (await M.listRequests()).filter((r) => ['new', 'asked', 'quoted'].includes(r.tab)).slice(0, 10);
      if (!reqs.length) return [text('No open requests right now. New ones arrive here as soon as a designer sends them.')];
      const label = { new: 'New', asked: 'Question asked', quoted: 'Quoted', won: 'Won', lost: 'Not chosen' } as const;
      return [choices('Your open requests:', reqs.map((r) => ({ id: `r:${r.brief.id}`, title: r.brief.title, description: `${r.designer.name} · ${r.brief.quantity} pcs · ${label[r.tab]}` })), 'See requests')];
    }
    case 'ord': {
      const orders = (await M.listMakerOrders()).filter((o) => !ACTIVE_DONE.includes(o.order.status)).slice(0, 10);
      if (!orders.length) return [text('No orders in progress. When a designer books your quote, it arrives here.')];
      return [choices('Your orders:', orders.map((o) => ({ id: `o:${o.order.id}`, title: o.order.code, description: `${o.brief.title} · ${o.meta.label}${o.myTurn ? ' · needs you' : ''}` })), 'See orders')];
    }
    case 'pay': {
      const p = await M.makerPayments();
      const acct = p.account ? (p.account.method === 'upi' ? p.account.upiId : `Bank ••${p.account.accountLast4}`) : 'not added';
      const recent = p.payouts.slice(0, 4).map((x) => `• ${formatINR(x.payout.amountPaise)} · ${x.order.code} · ${x.arrived ? 'paid' : 'on the way'}`).join('\n');
      return [choices([
        '*Your payments* (test payouts, no real money)',
        `Earned so far: ${formatINR(p.totals.earned)}`,
        `On the way to you: ${formatINR(p.totals.onTheWay)}`,
        `Still to come on active orders: ${formatINR(p.totals.balanceDue)}`,
        p.totals.frozen ? `Held while a problem is sorted: ${formatINR(p.totals.frozen)}` : '',
        `Paid to: ${acct}`,
        recent ? `\nRecent:\n${recent}` : '',
        `\nPayouts reach you within ${p.slaHours} hours of each release. You always receive your full quote; Threadline’s fee is paid by the designer.`,
      ].filter(Boolean).join('\n'), [{ id: 'pay:acct', title: 'Change payout' }, { id: 'menu', title: 'Menu' }])];
    }
    case 'post': await setFlow(uid, flowOf('post', 'photo', {})); return [text('Send a photo of your work: a finished piece, a swatch or the process. Write what it is in the same message.')];
    case 'page': {
      const g = await M.growthStats();
      const m = g.maker;
      const status = m.verificationStatus === 'verified' ? 'Verified ✓' : m.verificationStatus === 'pending' ? 'Verification in progress' : 'New (not verified yet)';
      const opts = [
        ...(m.verificationStatus === 'new' ? [{ id: 'pg:verify', title: 'Get verified' }] : []),
        { id: 'pg:photos', title: 'Add work photos' },
        { id: 'menu', title: 'Menu' },
      ];
      return [choices([
        `*${m.businessName}* · ${status}`,
        publicUrl(`/m/${m.slug}`),
        'Share this link with designers. It opens without an app or login.',
        '',
        `Seen by designers: ${g.stats.views} · Requests: ${g.stats.requests} · Quotes: ${g.stats.quotes} · Won: ${g.stats.won}`,
        `Followers: ${g.stats.followers} · Vouches: ${g.stats.vouches}`,
        g.tips.length ? `\nTo get more requests:\n${g.tips.slice(0, 2).map((x) => `• ${x.text}`).join('\n')}` : '',
      ].join('\n'), opts)];
    }
    case 'photos': await setFlow(uid, flowOf('photos', 'add', { n: 0 })); return [text('Send photos of your own work. Write what each one is in the same message. Type *menu* when you are done.')];
    case 'verify': await setFlow(uid, flowOf('verify', 'id', {})); return [text('Send a photo or PDF of your ID: Aadhaar, PAN or voter ID. Only the Threadline team can see it.')];
    case 'help': await setFlow(uid, flowOf('help', 'q', {})); return [text('Type your question for the Threadline team, with the order number if it is about an order.')];
    default: return [await menu()];
  }
}

async function requestCard(bid: T.ID): Promise<Out> {
  let req = await M.getRequest(bid);
  if (req.bm.status === 'sent') { await M.markRequestOpened(bid); req = await M.getRequest(bid); }
  const b = req.brief;
  const sizes = Object.entries(b.sizes).map(([k, v]) => `${k} ${v}`).join(' · ');
  const open = ['sent', 'quoting', 'quotes_ready'].includes(b.status) && !req.order;
  const lines = [
    `*${b.title}*`,
    `From ${req.designer.name}${req.designer.detail ? `, ${req.designer.detail}` : ''}`,
    req.connection ?? 'New to you',
    '',
    `Quantity: ${b.quantity} pcs${sizes ? ` (${sizes})` : ''}`,
    `Budget: ${b.targetPricePaise ? `${formatINR(b.targetPricePaise)}/pc landed` : 'not given'}`,
    `Needed by: ${b.deadline ? `${formatDate(b.deadline)} (${timeLeft(b.deadline)} away)` : 'flexible'}`,
    `Fabric: ${b.fabricSupply === 'designer' ? `${req.designer.name} supplies it` : b.fabricSupply === 'maker_on_spec' ? 'you source it to spec' : 'you source it (help needed)'}`,
    b.spec.fabric ? `Fabric spec: ${b.spec.fabric}` : '',
    b.spec.print ? `Print or finish: ${b.spec.print}${b.spec.colours ? ` · ${b.spec.colours} colours` : ''}` : '',
    `Product: ${b.productType} · ${b.category}`,
    b.deliverCity ? `Deliver to: ${b.deliverCity}` : '',
    [b.description, b.spec.notes].filter(Boolean).join('\n'),
    req.attachments.some((a) => a.kind === 'tech_pack') ? '📎 Tech pack attached' : '',
    req.why.length ? `\n*Why this reached you*\n${req.why.map((w) => `• ${w}`).join('\n')}` : '',
    req.questions.length ? `\n*Your questions*\n${req.questions.map((q) => `• ${q.question}\n  ${q.answer ? `${req.designer.name}: ${q.answer}` : 'Waiting for an answer'}`).join('\n')}` : '',
    req.parentQuote ? `\nLast time you quoted ${formatINR(req.parentQuote.pricePerPiecePaise)}/pc (${formatINR(req.parentQuote.landedPerPiecePaise)} landed).` : '',
    req.myQuote ? `\n*Your quote:* ${formatINR(req.myQuote.pricePerPiecePaise)}/pc · you receive ${formatINR(req.myQuote.totalPaise)} in full · valid to ${formatDate(req.myQuote.validUntil)}` : '',
    req.position ? `\nNot chosen this time. Your quote was ${req.position.rank} of ${req.position.of} by price.` : '',
  ].filter((l) => l !== '').join('\n').replace(/\n{3,}/g, '\n\n');
  const images = req.attachments.filter((a) => a.kind !== 'tech_pack' && a.uri).slice(0, 3).map((a) => a.uri);
  let opts: { id: string; title: string }[] = [];
  if (req.order) opts = [{ id: `o:${req.order.id}`, title: 'Open the order' }];
  else if (open && req.myQuote) opts = [{ id: `q:${bid}`, title: 'Change my quote' }, { id: `ask:${bid}`, title: 'Ask a question' }];
  else if (open) {
    opts = [{ id: `q:${bid}`, title: 'Send a quote' }];
    if (b.targetPricePaise) opts.push({ id: `b:${bid}`, title: 'Accept at budget' });
    opts.push({ id: `rx:${bid}`, title: 'More options' });
  }
  const out = opts.length ? choices(lines, opts) : text(lines);
  return images.length ? { ...out, images } : out;
}

// ── Quotes ─────────────────────────────────────────────────────────────────
interface QuoteData { bid: T.ID; qty: number; name: string; target?: number; sourcing: boolean; fabInc: boolean; price?: number; fabric: number; sample?: number; delivery?: number; gst?: number; days?: number; moq: number; lead?: number; note?: string; replaces?: boolean }

async function startQuote(uid: T.ID, bid: T.ID): Promise<Out[]> {
  const req = await M.getRequest(bid);
  const open = ['sent', 'quoting', 'quotes_ready'].includes(req.brief.status) && !req.order;
  if (!open) return [text('This request is no longer taking quotes.')];
  if (req.bm.status === 'sent') await M.markRequestOpened(bid);
  const data: QuoteData = { bid, qty: req.brief.quantity, name: req.designer.name, target: req.brief.targetPricePaise, sourcing: req.brief.fabricSupply !== 'designer', fabInc: false, fabric: 0, moq: req.maker.moq || 1, lead: req.maker.leadTimeDays || undefined, replaces: !!req.myQuote };
  const intro = `Quote for *${req.brief.title}* · ${data.qty} pcs. Every maker answers the same questions, so the designer compares like for like. Type *cancel* any time.${data.replaces ? '\nSending replaces your earlier quote.' : ''}`;
  if (data.sourcing) {
    await setFlow(uid, flowOf('quote', 'fabInc', data as unknown as Record<string, unknown>));
    return [text(intro), choices(`${data.name} needs you to source the fabric. Is fabric included in your price per piece?`, [{ id: 'f:inc', title: 'Included in price' }, { id: 'f:sep', title: 'Price it separately' }])];
  }
  await setFlow(uid, flowOf('quote', 'price', data as unknown as Record<string, unknown>));
  return [text(intro), pricePrompt(data)];
}

const pricePrompt = (q: QuoteData) => text(`What is your price per piece, in ₹? For ${q.qty} pieces, ${q.sourcing ? (q.fabInc ? 'including fabric' : 'production only') : 'job work on the designer’s fabric'}.${q.target ? `\n${q.name}’s budget is ${formatINR(q.target)}/pc landed, including GST and extras.` : ''}`);

function quoteLines(q: QuoteData) {
  return { pricePerPiecePaise: rupees(q.price ?? 0), fabricCostPaise: rupees(q.fabric), sampleCostPaise: rupees(q.sample ?? 0), deliveryCostPaise: rupees(q.delivery ?? 0), otherCharges: [], gstRatePct: q.gst ?? 5 };
}

function quoteReview(q: QuoteData): Out {
  const lines = quoteLines(q);
  const t = quoteTotals(lines, q.qty);
  const over = q.target && t.landedPerPiecePaise > q.target ? `, ${formatINR(t.landedPerPiecePaise - q.target)} above ${q.name}’s budget` : '';
  return choices([
    '*Your quote*',
    `Production: ${q.qty} × ${formatINR(lines.pricePerPiecePaise)} = ${formatINR(t.productionPaise)}`,
    lines.fabricCostPaise ? `Fabric: ${formatINR(lines.fabricCostPaise)}` : '',
    `Sample: ${lines.sampleCostPaise ? formatINR(lines.sampleCostPaise) : 'included'}`,
    `Delivery: ${lines.deliveryCostPaise ? formatINR(lines.deliveryCostPaise) : 'included'}`,
    `GST ${lines.gstRatePct}%: ${formatINR(t.gstPaise)}`,
    `Ready in ${q.days} days · minimum ${q.moq} pcs`,
    q.note ? `Note: “${q.note}”` : '',
    '',
    `*You receive, in full: ${formatINR(t.totalPaise)}*`,
    `Landed per piece (what the designer compares): ${formatINR(t.landedPerPiecePaise)}${over}`,
    '',
    'To add a note for the designer, just type it. Once sent, a quote cannot be edited; sending a new one replaces it.',
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n'), [{ id: 'f:send', title: 'Send quote' }, { id: 'f:edit', title: 'Change price' }, { id: 'f:cancel', title: 'Cancel' }]);
}

function amount(t: string): number | null {
  const s = t.replace(/[₹,\s]|rs\.?|rupees?|\/-|pcs?|days?/gi, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}
const wholeNumber = (t: string) => { const n = amount(t); return n != null && Number.isInteger(n) ? n : null; };

// ── Multi-step conversations ───────────────────────────────────────────────
async function continueFlow(uid: T.ID, flow: T.WaFlow, inp: WaInput, choice?: string): Promise<Out[]> {
  const t = (choice ?? inp.text ?? '').trim();
  const photos = inp.photos ?? [];
  const d = flow.data as Record<string, never>;
  const go = async (stepName: string, data: Record<string, unknown> = flow.data) => setFlow(uid, { ...flow, step: stepName, data });
  const done = async () => setFlow(uid);
  const needText = () => [text('Reply with text for this one, or type *cancel*.')];

  switch (flow.kind) {
    case 'quote': {
      const q = flow.data as unknown as QuoteData;
      const save = (s: string, patch: Partial<QuoteData>) => go(s, { ...q, ...patch });
      switch (flow.step) {
        case 'fabInc':
          if (t !== 'inc' && t !== 'sep') return [choices('Is fabric included in your price per piece?', [{ id: 'f:inc', title: 'Included in price' }, { id: 'f:sep', title: 'Price it separately' }])];
          if (t === 'sep') { await save('fabric', { fabInc: false }); return [text(`What is the fabric cost in total, in ₹, for all ${q.qty} pieces?`)]; }
          await save('price', { fabInc: true }); return [pricePrompt({ ...q, fabInc: true })];
        case 'fabric': {
          const n = amount(t);
          if (n == null || n <= 0) return [text('Reply with the total fabric cost as a number, like 12000.')];
          await save('price', { fabric: n }); return [pricePrompt(q)];
        }
        case 'price': {
          const n = amount(t);
          if (n == null || n <= 0) return [text('Reply with your price per piece as a number, like 180.')];
          await save('sample', { price: Math.round(n) });
          return [choices('What do you charge for the pre-production sample, in ₹?', [{ id: 'f:0', title: 'Included (₹0)' }])];
        }
        case 'sample': {
          const n = amount(t);
          if (n == null) return [text('Reply with a number, or 0 if the sample is included.')];
          await save('delivery', { sample: Math.round(n) });
          return [choices(`Delivery to ${q.name}, in ₹?`, [{ id: 'f:0', title: 'Included (₹0)' }])];
        }
        case 'delivery': {
          const n = amount(t);
          if (n == null) return [text('Reply with a number, or 0 if delivery is included.')];
          await save('gst', { delivery: Math.round(n) });
          return [choices('Which GST rate applies?', [0, 5, 12, 18].map((g) => ({ id: `f:${g}`, title: `${g}%`, description: g === 5 ? 'Most cotton garments and job work' : undefined })), 'Pick GST')];
        }
        case 'gst': {
          const n = amount(t.replace('%', ''));
          if (n == null || ![0, 5, 12, 18].includes(n)) return [text('Pick 0, 5, 12 or 18.')];
          await save('days', { gst: n });
          return [choices('How many days do you need to complete it, from when the fabric reaches you?', q.lead ? [{ id: `f:${q.lead}`, title: `${q.lead} days` }] : [])];
        }
        case 'days': {
          const n = wholeNumber(t);
          if (n == null || n < 1 || n > 365) return [text('Reply with the number of days, like 21.')];
          const next = { ...q, days: n };
          await save('review', { days: n });
          return [quoteReview(next)];
        }
        case 'review': {
          if (choice === 'cancel') { await done(); return [text('Quote not sent.')]; }
          if (choice === 'edit') { await save('price', {}); return [pricePrompt(q)]; }
          if (choice === 'send') {
            const inclusions = STANDARD_INCLUSIONS.filter((i) => i !== 'Stitching' && (i !== 'Fabric' || (q.sourcing && q.fabInc)));
            const exclusions = STANDARD_INCLUSIONS.filter((i) => !inclusions.includes(i));
            await M.submitQuote(q.bid, { ...quoteLines(q), inclusions: [...inclusions], exclusions: [...exclusions], moq: q.moq, leadTimeDays: q.days ?? 1, quantity: q.qty, note: q.note });
            await done();
            const confirmHours = await read((db) => db.settings.makerConfirmHours);
            return [text(`Quote sent to ${q.name} ✓\nIf ${q.name} books it, you will get a message here. Confirm within ${confirmHours} hours to start.`)];
          }
          if (!t) return [quoteReview(q)];
          await save('review', { note: t.slice(0, 500) });
          return [text('Note added.'), quoteReview({ ...q, note: t.slice(0, 500) })];
        }
      }
      break;
    }
    case 'ask': {
      if (!t) return needText();
      await M.askQuestion(d.bid, t);
      await done();
      return [text(`Sent to ${d.name} ✓ The answer comes back here.`)];
    }
    case 'decline': {
      const reason = DECLINE[Number(t)] ?? (t.length > 2 ? t : undefined);
      if (!reason) return [text('Pick a reason from the list.')];
      await M.declineRequest(d.bid, reason);
      await done();
      return [text('Declined. The designer is not told. Thank you for saying so quickly.')];
    }
    case 'cannot': {
      if (!t) return needText();
      await M.makerOrder.cannotTake(d.oid, t);
      await done();
      return [text('Turned down. The designer gets a full refund.')];
    }
    case 'fabric': {
      if (flow.step === 'count') {
        const n = wholeNumber(t);
        if (n == null || n < 0) return [text('Reply with the count as a number.')];
        await go('photo', { ...flow.data, count: n });
        const warn = n < (d.qty as number) ? `Short by ${(d.qty as number) - n}. Work pauses until the designer replies, so say what is missing in a message.\n` : '';
        return [choices(`${warn}Send a photo of the fabric as it arrived, or skip.`, [{ id: 'f:skip', title: 'Skip photo' }])];
      }
      const count = d.count as number;
      const note = choice === 'skip' ? `${count} counted on arrival.` : t || `${count} counted on arrival.`;
      await M.makerOrder.progress(d.oid, 'fabric_received', note, { count, photos });
      await done();
      return [text('Fabric count posted ✓'), await nextFor(d.oid)];
    }
    case 'sample':
    case 'update': {
      const isSample = flow.kind === 'sample';
      const acc = { photos: [...(d.photos as string[]), ...photos], note: t && !choice ? t : (d.note as string) };
      if (choice === 'post') {
        if (isSample) {
          if (!acc.photos.length) return [text('Send at least one photo of the sample first.')];
          await M.makerOrder.progress(d.oid, 'submit_sample', acc.note || 'Pre-production sample ready.', { photos: acc.photos });
          await done();
          return [text('Sample sent to the designer ✓ They approve it or ask for changes, and you hear here.'), await nextFor(d.oid)];
        }
        if (!acc.note && !acc.photos.length) return [text('Send a photo or a line first.')];
        await M.makerOrder.update(d.oid, acc.note || 'Progress photos.', acc.photos);
        await done();
        return [text('Update posted ✓ The designer sees it straight away.')];
      }
      if (!photos.length && !t) return [text(isSample ? 'Send the sample photos.' : 'Send a photo or a line.')];
      await go(flow.step, { ...flow.data, ...acc });
      const got = [acc.photos.length ? `${acc.photos.length} ${acc.photos.length === 1 ? 'photo' : 'photos'}` : '', acc.note ? 'a note' : ''].filter(Boolean).join(' and ');
      return [choices(`Got ${got}. Send more, or:`, [{ id: 'f:post', title: isSample ? 'Send to designer' : 'Post update' }])];
    }
    case 'pack': {
      if (flow.step === 'count') {
        const n = wholeNumber(t);
        if (n == null || n < 0) return [text('Reply with the count as a number.')];
        await go('photo', { ...flow.data, count: n });
        return [choices('Send a photo of the packed parcel, or skip.', [{ id: 'f:skip', title: 'Skip photo' }])];
      }
      await M.makerOrder.progress(d.oid, 'qc_passed', `All ${d.count} pieces checked and packed.`, { count: d.count as number, photos });
      await done();
      return [text('Marked ready to send ✓'), await nextFor(d.oid)];
    }
    case 'dispatch': {
      if (flow.step === 'carrier') {
        if (t.length < 2) return [text('Reply with the courier name.')];
        await go('tracking', { ...flow.data, carrier: t });
        return [text('What is the tracking number?')];
      }
      if (flow.step === 'tracking') {
        if (t.length < 3) return [text('Reply with the tracking number.')];
        const row = await myOrder(d.oid);
        await go('count', { ...flow.data, tracking: t.toUpperCase(), qty: row.order.quantity });
        return [choices(`How many pieces are in the parcel? The order is ${row.order.quantity}.`, [{ id: `f:${row.order.quantity}`, title: `All ${row.order.quantity}` }])];
      }
      const n = wholeNumber(t);
      if (n == null) return [text('Reply with the count as a number.')];
      await M.makerOrder.dispatch(d.oid, { carrier: d.carrier, number: d.tracking }, n);
      await done();
      return [text(`Dispatched ✓ ${d.carrier} ${d.tracking}. The designer can track it. The balance is released after delivery and inspection.`)];
    }
    case 'late': {
      if (flow.step === 'days') {
        const n = wholeNumber(t);
        if (n == null || n < 1 || n > 90) return [text('Pick how many days.')];
        const row = await myOrder(d.oid);
        const due = row.order.revisedDueDate ?? row.order.dueDate;
        const newDate = new Date(Math.max(due ? new Date(due).getTime() : 0, Date.now()) + n * 86400000).toISOString();
        await go('reason', { ...flow.data, newDate });
        return [text(`New date: ${formatDate(newDate)}. In a line, why? e.g. “The indigo vat needs two more days to rest.”`)];
      }
      if (!t) return needText();
      await M.makerOrder.delay(d.oid, d.newDate, t);
      await done();
      return [text('New date posted ✓ Saying so early protects your rating. The designer accepts it or cancels what has not started; you hear here.')];
    }
    case 'problem': {
      if (!t) return needText();
      await M.makerOrder.replyProblem(d.did, t);
      await done();
      return [text('Reply sent ✓ The money stays held until it is sorted.')];
    }
    case 'price': {
      if (flow.step === 'amount') {
        const n = amount(t);
        if (n == null) return [text('Reply with the extra cost as a number, or 0.')];
        await go('days', { ...flow.data, amount: n });
        return [choices('Do you need extra days for this change?', [{ id: 'f:0', title: 'No extra days' }, ...DELAY_DAYS.map((x) => ({ id: `f:${x}`, title: `${x} more days` }))], 'Pick days')];
      }
      const n = wholeNumber(t) ?? 0;
      const row = await myOrder(d.oid);
      const due = row.order.revisedDueDate ?? row.order.dueDate;
      await M.makerOrder.priceChange(d.cid, d.amount, n && due ? new Date(new Date(due).getTime() + n * 86400000).toISOString() : undefined);
      await done();
      return [text('Price sent to the designer ✓ No work changes until they approve it.')];
    }
    case 'chat': {
      if (!t) return needText();
      await sendMessage(d.cid, t);
      await done();
      return [text(`Sent to ${d.name} ✓`)];
    }
    case 'post': {
      if (flow.step === 'photo') {
        if (!photos.length) return [text('Send a photo first.')];
        if (t.length >= 3) return finishPost(uid, photos[0], t);
        await go('title', { photo: photos[0] });
        return [text('What is it? One line, like “New indigo strike-offs”.')];
      }
      if (t.length < 3) return [text('Say what it is in a few words.')];
      return finishPost(uid, d.photo, t);
    }
    case 'photos': {
      if (!photos.length) return [text('Send photos, or type *menu* when you are done.')];
      const self = await M.getMakerSelf();
      for (const uri of photos) await M.addPortfolio({ uri, caption: t.length >= 2 ? t : `${self.maker.crafts[0] ?? 'Our'} work` });
      return [text(`Added to your page ✓ You have ${self.portfolio.length + photos.length} photos. Send more, or type *menu*.`)];
    }
    case 'verify': {
      if (!photos.length) return [text('Send a photo or PDF of the document.')];
      if (flow.step === 'id') {
        await M.uploadDocument({ docType: 'id', uri: photos[0], fileName: 'id-photo.jpg' });
        await go('proof');
        return [text('ID received ✓ Now a business proof: Udyam certificate, GST, shop licence, or a bank letter in the business name.')];
      }
      await M.uploadDocument({ docType: 'business_proof', uri: photos[0], fileName: 'business-proof.jpg' });
      await done();
      return [text('Thank you ✓ The Threadline team checks your documents and you hear here. Until then your page shows *New*. Nobody becomes Verified without this check.')];
    }
    case 'payout': {
      if (flow.step === 'upi') {
        const r = M.payoutSchema.safeParse({ method: 'upi', upiId: t, nameOnAccount: 'xx' });
        if (!r.success) return [text('That does not look like a UPI ID. It looks like name@okbank.')];
        await go('otp', { upi: t });
        return [text(`To change where you are paid, reply with the code we sent to your phone.${backendMode === 'local' ? `\n(Demo: no SMS is sent. The test code is ${DEV_OTP}.)` : ''}`)];
      }
      const self = await M.getMakerSelf();
      await M.setPayoutAccount({ method: 'upi', upiId: d.upi, nameOnAccount: self.payout?.nameOnAccount ?? self.maker.ownerName ?? self.user.fullName }, t);
      await done();
      return [text(`Payouts now go to ${d.upi} ✓`)];
    }
    case 'help': {
      if (!t) return needText();
      await write((db) => audit(db, { actorId: uid, action: 'support.whatsapp', entity: 'user', entityId: uid, after: { message: t.slice(0, 1000) } }));
      await done();
      return [text('Sent to the Threadline team ✓ They reply in this chat.')];
    }
    case 'loose': {
      if (choice === 'no' || !choice) { await done(); return [await menu()]; }
      const content = flow.data as { text?: string; photos?: string[] };
      await M.makerOrder.update(choice, content.text && content.text.length >= 3 ? content.text : 'Progress photos.', content.photos ?? []);
      await done();
      const row = await myOrder(choice);
      return [text(`Posted on ${row.order.code} ✓ The designer sees it straight away.`)];
    }
  }
  await done();
  return [await menu()];
}

async function finishPost(uid: T.ID, photo: string, title: string): Promise<Out[]> {
  const self = await M.getMakerSelf();
  await M.createPost({ kind: 'work', title: title.slice(0, 80), mediaUri: photo, madeWithTags: self.maker.crafts.slice(0, 3) });
  await setFlow(uid);
  const g = await M.growthStats();
  return [text(`Posted ✓ It reaches your ${g.stats.followers} ${g.stats.followers === 1 ? 'follower' : 'followers'} on Threadline.`)];
}

/** A message outside any question: offer to post it on an order, or show the menu. */
async function loose(uid: T.ID, inp: WaInput): Promise<Out[]> {
  const t = (inp.text ?? '').trim();
  const photos = inp.photos ?? [];
  const orders = (await M.listMakerOrders()).filter((o) => ['confirmed', 'fabric_received', 'sampling', 'changes_requested', 'sample_approved', 'in_production', 'quality_check', 'ready_to_send'].includes(o.order.status));
  if ((photos.length || t.length >= 3) && orders.length) {
    await setFlow(uid, flowOf('loose', 'pick', { text: t, photos }));
    return [choices('Post this as an update for the designer?', [...orders.slice(0, 9).map((o) => ({ id: `f:${o.order.id}`, title: o.order.code, description: o.brief.title })), { id: 'f:no', title: 'No, show menu', description: 'Nothing is posted' }], 'Choose order')];
  }
  return [text('I did not catch that. Tap a button, or pick from the menu.'), await menu()];
}

// ── Onboarding on WhatsApp ─────────────────────────────────────────────────
const OB_STEPS = ['name', 'claim', 'business', 'type', 'craft', 'city', 'moq', 'lead', 'price', 'capacity', 'fabric', 'photos', 'upi', 'upiName'] as const;
type ObStep = (typeof OB_STEPS)[number];

const SUGGEST: Partial<Record<T.BusinessType, string[]>> = {
  printer: ['Block printing', 'Dabu printing', 'Ajrakh', 'Screen printing', 'Digital printing', 'Natural dyeing'],
  dyer: ['Natural dyeing', 'Bandhani', 'Dabu printing', 'Ajrakh'],
  weaver: ['Handloom weaving', 'Jamdani'],
  embroiderer: ['Hand embroidery', 'Chikankari', 'Machine embroidery'],
  tailor: ['Stitching', 'Pattern making', 'Finishing'],
  finisher: ['Finishing', 'Stitching'],
  pattern_maker: ['Pattern making', 'Stitching'],
  fabric_supplier: ['Fabric supply'],
  unit: ['Stitching', 'Knitwear', 'Screen printing', 'Machine embroidery', 'Finishing', 'Pattern making'],
};

async function obNeeds(stepName: ObStep, data: Record<string, unknown>): Promise<boolean> {
  if (stepName === 'name') return false;
  if (stepName === 'claim') return !!data.claimId && !data.claimAsked;
  const self = await M.getMakerSelf();
  const m = self.maker;
  switch (stepName) {
    case 'business': return !m.businessName;
    case 'type': return !data.claimed && !data.typed;
    case 'craft': return !m.crafts.length || !!data.moreCrafts;
    case 'city': return !m.city;
    case 'moq': return !m.moq;
    case 'lead': return !m.leadTimeDays;
    case 'price': return !m.priceMinPaise;
    case 'capacity': return !m.monthlyCapacityPcs;
    case 'fabric': return !data.claimed && !data.fabricAsked;
    case 'photos': return self.portfolio.length < 3 || !!data.photosOpen;
    case 'upi': return !self.payout && !data.upi;
    case 'upiName': return !self.payout && !!data.upi;
  }
  return false;
}

async function obPrompt(stepName: ObStep, data: Record<string, unknown>): Promise<Out> {
  const self = stepName === 'claim' ? undefined : await M.getMakerSelf().catch(() => undefined);
  switch (stepName) {
    case 'claim': return choices(String(data.claimText), [{ id: 'f:yes', title: 'Yes, that’s mine' }, { id: 'f:no', title: 'No, it isn’t' }]);
    case 'business': return text('What is your business or unit called? e.g. “Imran Prints”');
    case 'type': return choices('What kind of work do you do?', BUSINESS_TYPES.map((b) => ({ id: `f:${b.key}`, title: b.label })), 'Choose');
    case 'craft': {
      const have = self?.maker.crafts ?? [];
      const sug = [...(SUGGEST[self?.maker.businessType ?? 'unit'] ?? []), ...CRAFTS].filter((c, i, a) => a.indexOf(c) === i && !have.includes(c)).slice(0, 10);
      return choices(have.length ? 'Which other craft or service?' : 'Which craft or service do you offer? Pick your main one; you can add more next. Or type it.', sug.map((c) => ({ id: `f:${c}`, title: c })), 'Pick a craft');
    }
    case 'city': return text('Which city or town are you in?');
    case 'moq': return text('What is the smallest order you take, in pieces? e.g. 30');
    case 'lead': return text('How many days do you usually need for an order of that size? e.g. 21');
    case 'price': return text('Your usual price per piece, lowest and highest, in ₹. e.g. 150 - 400');
    case 'capacity': return text('How many pieces can you take on in a month? e.g. 500');
    case 'fabric': return choices('Can you source fabric for designers?', [{ id: 'f:none', title: 'No, job work only' }, { id: 'f:on_spec', title: 'Yes, to their spec' }, { id: 'f:full', title: 'Yes, and help choose' }]);
    case 'photos': {
      const n = self?.portfolio.length ?? 0;
      return n >= 3 ? choices(`You have ${n} photos. Send more, or:`, [{ id: 'f:done', title: 'That’s enough' }]) : text(`Send ${n ? `${3 - n} more` : 'at least 3'} ${3 - n === 1 ? 'photo' : 'photos'} of your own work. Write what each one is in the same message. Designers decide from these.`);
    }
    case 'upi': return text('Where should we pay you? Reply with your UPI ID, like name@okbank.');
    case 'upiName': return choices('Whose name is on that UPI account?', [{ id: 'f:same', title: 'Same as mine' }]);
    default: return text('');
  }
}

async function obAdvance(uid: T.ID, from: number, data: Record<string, unknown>, prefix: Out[] = []): Promise<Out[]> {
  for (let i = from; i < OB_STEPS.length; i++) {
    if (await obNeeds(OB_STEPS[i], data)) {
      await setFlow(uid, flowOf('ob', OB_STEPS[i], data));
      return [...prefix, await obPrompt(OB_STEPS[i], data)];
    }
  }
  // Everything is in: publish the page with a New label. Only the Threadline team can verify.
  await M.saveMakerProfile({}, undefined, true);
  await setFlow(uid);
  const self = await M.getMakerSelf();
  return [...prefix, choices([
    '🎉 *Your Threadline page is live* with a *New* label.',
    publicUrl(`/m/${self.maker.slug}`),
    '',
    'Designers can now send you requests, and you will get them here. Quote, send updates and get paid, all in this chat.',
    'To become *Verified*, send your ID and a business proof. Verified makers rank higher.',
  ].join('\n'), [{ id: 'pg:verify', title: 'Get verified' }, { id: 'menu', title: 'Menu' }])];
}

async function onboarding(uid: T.ID, flow: T.WaFlow | undefined, inp: WaInput, hasProfile: boolean): Promise<Out[]> {
  const intro = text('Namaste 👋 This is *Threadline*. Designers you know send you production requests here, and you quote, send updates and get paid, all on WhatsApp. No app needed.\n\nLet’s set up your page. It takes about 5 minutes, and if you stop halfway, what you have entered is kept.');
  if (!flow || flow.kind !== 'ob') {
    if (!hasProfile) { await setFlow(uid, flowOf('ob', 'name', {})); return [intro, text('First, what is your name?')]; }
    return obAdvance(uid, 1, {}, [intro]);
  }
  const t = (inp.payload?.startsWith('f:') ? inp.payload.slice(2) : inp.text ?? '').trim();
  const photos = inp.photos ?? [];
  const data = { ...flow.data };
  const idx = OB_STEPS.indexOf(flow.step as ObStep);
  if (/^(cancel|stop)$/i.test(t)) return [text('Your details so far are saved. Carry on whenever you are ready.'), await obPrompt(flow.step as ObStep, data)];
  if (photos.length && flow.step !== 'photos') return [text('Reply with text for this one.'), await obPrompt(flow.step as ObStep, data)];

  switch (flow.step as ObStep) {
    case 'name': {
      if (t.length < 2) return [text('Please type your name.')];
      if (!hasProfile) await chooseRole('maker', t);
      const pages = await M.claimablePages();
      if (pages[0]) {
        const p = pages[0];
        const v = p.vouches[0];
        data.claimId = p.maker.id;
        data.claimText = `${v ? `${v.by.name} has` : 'A designer has'} already added *${p.maker.businessName}* (${[p.maker.crafts[0], p.maker.city].filter(Boolean).join(', ')}) to Threadline${v ? ` and vouched for it: “${v.line}”` : ''}.\nIs this your business?`;
      }
      return obAdvance(uid, idx + 1, data, [text(`Nice to meet you, ${t.split(' ')[0]}.`)]);
    }
    case 'claim': {
      data.claimAsked = true;
      if (t === 'yes') { await M.claimPage(String(data.claimId)); data.claimed = true; return obAdvance(uid, idx + 1, data, [text('Done ✓ The page and its vouches are yours now. A few more details.')]); }
      return obAdvance(uid, idx + 1, data);
    }
    case 'business':
      if (t.length < 2) return [text('Please type your business name.')];
      await M.saveMakerProfile({ businessName: t.slice(0, 80) });
      break;
    case 'type': {
      const bt = BUSINESS_TYPES.find((b) => b.key === t || b.label.toLowerCase() === t.toLowerCase());
      if (!bt) return [await obPrompt('type', data)];
      await M.saveMakerProfile({ businessType: bt.key });
      data.typed = true;
      break;
    }
    case 'craft': {
      if (t === 'done') { data.moreCrafts = false; break; }
      if (t === 'more') { data.moreCrafts = true; return [await obPrompt('craft', data)]; }
      const craft = CRAFTS.find((c) => c.toLowerCase() === t.toLowerCase()) ?? CRAFTS.find((c) => c.toLowerCase().includes(t.toLowerCase()) && t.length >= 4);
      if (!craft) return [text(`I could not match “${t}”. Pick from the list.`), await obPrompt('craft', data)];
      const self = await M.getMakerSelf();
      const crafts = [...new Set([...self.maker.crafts, craft])];
      await M.saveMakerProfile({ crafts });
      data.moreCrafts = false;
      await setFlow(uid, flowOf('ob', 'craft', data));
      return [choices(`Added: ${crafts.join(', ')}.`, [{ id: 'f:more', title: 'Add another' }, { id: 'f:done', title: 'That’s all' }])];
    }
    case 'city':
      if (t.length < 2) return [text('Please type your city.')];
      await M.saveMakerProfile({ city: t.slice(0, 60) });
      break;
    case 'moq': case 'lead': case 'capacity': {
      const n = wholeNumber(t);
      if (n == null || n < 1 || (flow.step === 'lead' && n > 365)) return [text('Reply with a number.')];
      await M.saveMakerProfile(flow.step === 'moq' ? { moq: n } : flow.step === 'lead' ? { leadTimeDays: n } : { monthlyCapacityPcs: n });
      break;
    }
    case 'price': {
      const nums = (t.match(/\d+(\.\d+)?/g) ?? []).map(Number).filter((n) => n > 0);
      if (!nums.length) return [text('Reply with two numbers, like 150 - 400.')];
      const lo = Math.min(...nums.slice(0, 2)), hi = Math.max(...nums.slice(0, 2));
      await M.saveMakerProfile({ priceMinPaise: rupees(lo), priceMaxPaise: rupees(hi), priceUnit: 'pc' });
      break;
    }
    case 'fabric': {
      if (!['none', 'on_spec', 'full'].includes(t)) return [await obPrompt('fabric', data)];
      await M.saveMakerProfile({ fabricSourcing: t as 'none' | 'on_spec' | 'full' });
      data.fabricAsked = true;
      break;
    }
    case 'photos': {
      if (t === 'done') { data.photosOpen = false; break; }
      if (!photos.length) return [await obPrompt('photos', data)];
      const self = await M.getMakerSelf();
      for (const uri of photos) await M.addPortfolio({ uri, caption: t.length >= 2 ? t : `${self.maker.crafts[0] ?? 'Our'} work` });
      data.photosOpen = true;
      await setFlow(uid, flowOf('ob', 'photos', data));
      return [text('Got it ✓'), await obPrompt('photos', data)];
    }
    case 'upi': {
      const r = M.payoutSchema.safeParse({ method: 'upi', upiId: t, nameOnAccount: 'xx' });
      if (!r.success) return [text('That does not look like a UPI ID. It looks like name@okbank.')];
      data.upi = t;
      break;
    }
    case 'upiName': {
      const self = await M.getMakerSelf();
      const name = t === 'same' ? self.maker.ownerName || self.user.fullName : t;
      if (name.length < 2) return [text('Type the name on the account.')];
      const { nameMatch } = await M.setPayoutAccount({ method: 'upi', upiId: String(data.upi), nameOnAccount: name });
      return obAdvance(uid, idx + 1, data, nameMatch ? [] : [text('Noted. The name differs from yours, so the Threadline team will confirm the account before the first payout.')]);
    }
  }
  return obAdvance(uid, idx + 1, data);
}
