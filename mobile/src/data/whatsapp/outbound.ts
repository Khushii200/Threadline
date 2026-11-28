/**
 * Outbound WhatsApp messages to makers. Every notification addressed to a maker becomes a
 * WhatsApp message, with buttons for whatever the maker can do next. Pure functions over the
 * database, run inside the same transaction as the change that caused them.
 */
import { releaseSchedule } from '@/domain/fees';
import { balances } from '@/domain/ledger';
import { formatINR } from '@/domain/money';
import { statusMeta } from '@/domain/orderMachine';
import type * as T from '@/domain/types';
import { formatDate, timeLeft } from '@/lib/format';
import { newId, type DB } from '../local/store';
import { choices, text, type Out } from './model';

const designerName = (d: DB, id: T.ID) => {
  const p = d.designerProfiles.find((x) => x.id === id);
  return p ? `${p.displayName}${p.studioName ? `, ${p.studioName}` : ''}` : 'A designer';
};
const firstName = (d: DB, id: T.ID) => d.designerProfiles.find((x) => x.id === id)?.displayName ?? 'The designer';

export const CAN_DELAY: T.Order['status'][] = ['confirmed', 'fabric_in_transit', 'fabric_received', 'sampling', 'changes_requested', 'sample_approved', 'in_production', 'quality_check', 'ready_to_send'];

/** Short brief summary used in request messages. */
export function briefLines(d: DB, b: T.Brief): string {
  return [
    `${b.title} · ${b.quantity} pcs`,
    `Budget: ${b.targetPricePaise ? `${formatINR(b.targetPricePaise)}/pc` : 'not given'}`,
    `Needed by: ${b.deadline ? formatDate(b.deadline) : 'flexible'}`,
    `Fabric: ${b.fabricSupply === 'designer' ? `${firstName(d, b.designerId)} supplies it` : 'you source it'}`,
  ].join('\n');
}

/** What the maker can do on this order right now, as a message with buttons. */
export function orderNext(d: DB, o: T.Order): Out {
  const b = d.briefs.find((x) => x.id === o.briefId);
  const s = releaseSchedule(o.agreedTotalPaise, o.paymentPlan, o.split, o.advanceApproved);
  const she = firstName(d, o.designerId);
  const dispute = d.disputes.find((x) => x.orderId === o.id && x.status === 'open');
  const change = d.changeRequests.find((c) => c.orderId === o.id && c.status === 'requested');
  const opts: { id: string; title: string; description?: string }[] = [];
  let t: string;

  if (dispute) {
    t = `*Problem ${dispute.code}:* ${dispute.piecesAffected} pieces. “${dispute.description}”\n${formatINR(dispute.frozenAmountPaise)} is held until it is sorted. Reply within ${d.settings.makerDisputeReplyHours} hours, before Threadline steps in.`;
    opts.push({ id: `opr:${o.id}`, title: 'Reply with a fix' });
  } else if (change) {
    t = `*Change requested:* “${change.description}”\nPrice it before any work changes.`;
    opts.push({ id: `och:${o.id}`, title: 'Price the change' });
  } else {
    switch (o.status) {
      case 'paid_protected':
        t = `${she} booked your quote. ${formatINR(o.agreedTotalPaise)} is in protected payment for you.\nConfirm within ${o.confirmBy ? timeLeft(o.confirmBy) : `${d.settings.makerConfirmHours} h`}${s.advance ? ` and your material advance of ${formatINR(s.advance)} is released` : ''}. If you do not confirm in time, ${she} is refunded.`;
        opts.push({ id: `oc:${o.id}`, title: 'Confirm order' }, { id: `ox:${o.id}`, title: 'I can’t take it' });
        break;
      case 'confirmed':
      case 'fabric_received':
        if (o.status === 'confirmed' && o.fabricBy === 'designer') {
          t = `Waiting for ${she}’s fabric. When it arrives, count it before cutting. Shortfalls are flagged now, not later.`;
          opts.push({ id: `of:${o.id}`, title: 'Fabric arrived' });
        } else if (o.kind === 'trial_sample') {
          t = 'Make the trial piece. This order is the sample.';
          opts.push({ id: `os:${o.id}`, title: 'Start making it' });
        } else {
          t = `Make the pre-production sample and send photos when it is ready. ${she} approves it before the full run${s.sample ? `, and approval releases ${formatINR(s.sample)}` : ''}.`;
          opts.push({ id: `os:${o.id}`, title: 'Start the sample' });
        }
        break;
      case 'fabric_in_transit':
        t = `${she}’s fabric is on its way. Count it when it arrives, before cutting.`;
        opts.push({ id: `of:${o.id}`, title: 'Fabric arrived' });
        break;
      case 'sampling':
      case 'changes_requested': {
        const notes = [...d.sampleReviews].reverse().find((r) => r.orderId === o.id && r.decision === 'changes')?.notes;
        t = o.status === 'changes_requested' && notes ? `${she} asked for changes: “${notes}”\nSend photos of the revised sample.` : `Send photos of the sample: the full piece, a close-up, and next to ${she}’s swatch.`;
        opts.push({ id: `osp:${o.id}`, title: 'Send sample photos' });
        break;
      }
      case 'sample_ready':
        t = `Your sample is with ${she}. Approval releases your next payment.`;
        break;
      case 'sample_approved':
        t = `Sample approved${s.sample ? `: ${formatINR(s.sample)} released` : ''}. The approved sample is the quality reference for every piece.`;
        opts.push({ id: `orun:${o.id}`, title: 'Start the full run' });
        break;
      case 'in_production':
        t = `In production. Send a photo and a line at each stage; ${she} sees it straight away.`;
        opts.push({ id: `ou:${o.id}`, title: 'Post an update' }, { id: `oq:${o.id}`, title: 'All made: check' });
        break;
      case 'quality_check':
        t = 'Check each piece against the approved sample, then pack and count.';
        opts.push({ id: `opk:${o.id}`, title: 'Packed and counted' });
        break;
      case 'ready_to_send':
        t = `Ready to send. Add the courier and tracking number; the count must be ${o.quantity}.`;
        opts.push({ id: `od:${o.id}`, title: 'Dispatch' });
        break;
      case 'dispatched':
        t = 'On its way. The balance is released after delivery and inspection.';
        break;
      case 'delivered':
        t = `Delivered. ${she} has ${o.inspectionDeadline ? timeLeft(o.inspectionDeadline) : 'the inspection window'} to inspect; the balance is released when ${she} accepts or the window ends.`;
        break;
      default:
        t = `${statusMeta[o.status].label}.`;
    }
  }
  if (CAN_DELAY.includes(o.status) && !o.pendingDelay && !dispute) opts.push({ id: `ol:${o.id}`, title: 'Running late?' });
  if (o.pendingDelay) t += `\nYou posted a new date, ${formatDate(o.pendingDelay.newDate)}. Waiting for ${she} to accept.`;
  return choices(`*${o.code}* · ${b?.title ?? 'Order'}\n${t}`, opts, 'What next');
}

/** Money summary for one order. */
export function orderMoney(d: DB, o: T.Order): string {
  const s = releaseSchedule(o.agreedTotalPaise, o.paymentPlan, o.split, o.advanceApproved);
  const bal = balances(d.transactions.filter((t) => t.orderId === o.id));
  return [
    `You receive, in full: ${formatINR(o.agreedTotalPaise)}`,
    s.advance ? `· Advance on confirming: ${formatINR(s.advance)}` : '',
    s.sample ? `· When the sample is approved: ${formatINR(s.sample)}` : '',
    `· When delivery is accepted: ${formatINR(s.delivery)}`,
    `Released so far: ${formatINR(bal.released)}`,
  ].filter(Boolean).join('\n');
}

const idOf = (link?: string) => (link ?? '').split('/').filter(Boolean).pop() ?? '';

/** The WhatsApp message for one notification addressed to a maker. */
export function fromNotification(d: DB, n: T.Notification): Out {
  const id = idOf(n.deepLink);
  switch (n.event) {
    case 'new_request':
    case 'reorder': {
      const b = d.briefs.find((x) => x.id === id);
      if (!b) break;
      const head = n.event === 'reorder' ? `*Reorder from ${designerName(d, b.designerId)}*\n${n.body}` : `*New request from ${designerName(d, b.designerId)}*`;
      return choices(`${head}\n\n${briefLines(d, b)}`, [
        { id: `r:${b.id}`, title: 'View request' }, { id: `q:${b.id}`, title: 'Send a quote' },
        ...(n.event === 'new_request' ? [{ id: `dec:${b.id}`, title: 'Not for me' }] : []),
      ], 'Choose', n.event);
    }
    case 'question_answered': {
      const b = d.briefs.find((x) => x.id === id);
      if (!b) break;
      return choices(`*${firstName(d, b.designerId)} answered your question* on ${b.title}:\n“${n.body}”`, [{ id: `q:${b.id}`, title: 'Send a quote' }, { id: `r:${b.id}`, title: 'View request' }], 'Choose', n.event);
    }
    case 'message': {
      const c = d.conversations.find((x) => x.id === id);
      if (!c) break;
      const o = c.orderId ? d.orders.find((x) => x.id === c.orderId) : undefined;
      return choices(`💬 *${firstName(d, c.designerId)}*${o ? ` · ${o.code}` : ''}:\n${n.body}`, [{ id: `chat:${c.id}`, title: 'Reply' }], 'Choose', n.event);
    }
    case 'payment_released':
      return text(`💰 *${n.title}*\n${n.body}`, { template: n.event });
    case 'cancelled':
      return text(`*${n.title}*\n${n.body}`, { template: n.event });
    default: {
      const o = d.orders.find((x) => x.id === id);
      if (o) {
        const next = orderNext(d, o);
        // The order step already says who booked; other events lead with what just happened.
        return { ...next, text: n.event === 'order_booked' ? `🎉 ${next.text}` : `*${n.title}*\n\n${next.text}`, template: n.event };
      }
    }
  }
  return text(`*${n.title}*\n${n.body}`, { template: n.event });
}

export function pushOut(d: DB, userId: T.ID, m: Out, at = new Date().toISOString()) {
  d.waMessages.push({ id: newId('wa'), userId, dir: 'out', createdAt: at, ...m });
}

/** Send notifications created since `from` to makers on WhatsApp. */
export function fanOut(d: DB, from: number) {
  for (const n of d.notifications.slice(from)) {
    const m = d.makerProfiles.find((x) => x.id === n.recipientProfileId);
    if (!m?.userId) continue;
    pushOut(d, m.userId, fromNotification(d, n), n.createdAt);
  }
}
