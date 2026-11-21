/**
 * Order state machine, from the website's "Order status map" sheet: 20 main states (brief +
 * order) and side states. Every state says whose turn it is. Only the transitions below are
 * legal; the repository refuses anything else. Status changes never happen from the client
 * directly in Supabase mode — they go through the `order-transition` Edge Function, which
 * imports this same module.
 */
export type OrderStatus =
  // Booking
  | 'paid_protected' | 'confirmed' | 'fabric_in_transit' | 'fabric_received'
  // Production
  | 'sampling' | 'sample_ready' | 'changes_requested' | 'sample_approved' | 'in_production' | 'quality_check' | 'ready_to_send'
  // Delivery and close
  | 'dispatched' | 'delivered' | 'accepted' | 'reviewed' | 'closed'
  // Side states
  | 'maker_not_confirmed' | 'declined_by_maker' | 'problem_reported' | 'fix_in_progress' | 'with_threadline' | 'part_refunded' | 'cancelled';

export type Actor = 'designer' | 'maker' | 'threadline' | 'system';
export type Turn = 'designer' | 'maker' | 'threadline' | 'none';

export type OrderEvent =
  | 'maker_confirm' | 'maker_cannot_take' | 'confirm_timeout'
  | 'fabric_sent' | 'fabric_received' | 'start_sampling'
  | 'submit_sample' | 'approve_sample' | 'request_changes'
  | 'start_production' | 'start_qc' | 'qc_passed' | 'dispatch' | 'mark_delivered'
  | 'accept_delivery' | 'auto_accept' | 'report_problem' | 'maker_fix' | 'escalate' | 'resolve_dispute'
  | 'review' | 'close' | 'cancel';

interface Transition { from: OrderStatus[]; to: OrderStatus; actors: Actor[] }

export const transitions: Record<OrderEvent, Transition> = {
  maker_confirm: { from: ['paid_protected'], to: 'confirmed', actors: ['maker'] },
  maker_cannot_take: { from: ['paid_protected'], to: 'declined_by_maker', actors: ['maker'] },
  confirm_timeout: { from: ['paid_protected'], to: 'maker_not_confirmed', actors: ['system', 'threadline'] },
  fabric_sent: { from: ['confirmed'], to: 'fabric_in_transit', actors: ['designer', 'threadline'] },
  fabric_received: { from: ['confirmed', 'fabric_in_transit'], to: 'fabric_received', actors: ['maker'] },
  start_sampling: { from: ['confirmed', 'fabric_received'], to: 'sampling', actors: ['maker'] },
  submit_sample: { from: ['sampling', 'changes_requested'], to: 'sample_ready', actors: ['maker'] },
  approve_sample: { from: ['sample_ready'], to: 'sample_approved', actors: ['designer', 'threadline'] },
  request_changes: { from: ['sample_ready'], to: 'changes_requested', actors: ['designer', 'threadline'] },
  // Trial-sample orders skip the pre-production sample (the order IS the sample); commands enforce that.
  start_production: { from: ['sample_approved', 'confirmed', 'fabric_received'], to: 'in_production', actors: ['maker'] },
  start_qc: { from: ['in_production'], to: 'quality_check', actors: ['maker', 'threadline'] },
  qc_passed: { from: ['quality_check'], to: 'ready_to_send', actors: ['maker', 'threadline', 'designer'] },
  dispatch: { from: ['ready_to_send'], to: 'dispatched', actors: ['maker', 'threadline'] },
  mark_delivered: { from: ['dispatched'], to: 'delivered', actors: ['designer', 'maker', 'system', 'threadline'] },
  accept_delivery: { from: ['delivered'], to: 'accepted', actors: ['designer'] },
  auto_accept: { from: ['delivered'], to: 'accepted', actors: ['system'] },
  report_problem: { from: ['delivered', 'accepted'], to: 'problem_reported', actors: ['designer'] },
  maker_fix: { from: ['problem_reported'], to: 'fix_in_progress', actors: ['maker'] },
  escalate: { from: ['problem_reported', 'fix_in_progress'], to: 'with_threadline', actors: ['designer', 'maker', 'system'] },
  resolve_dispute: { from: ['problem_reported', 'fix_in_progress', 'with_threadline'], to: 'accepted', actors: ['designer', 'threadline'] },
  review: { from: ['accepted', 'part_refunded'], to: 'reviewed', actors: ['designer'] },
  close: { from: ['accepted', 'reviewed', 'part_refunded'], to: 'closed', actors: ['designer', 'system', 'threadline'] },
  cancel: {
    from: ['paid_protected', 'confirmed', 'fabric_in_transit', 'fabric_received', 'sampling', 'sample_ready', 'changes_requested', 'maker_not_confirmed', 'declined_by_maker'],
    to: 'cancelled',
    actors: ['designer', 'threadline'],
  },
};

export class TransitionError extends Error {}

export function canTransition(from: OrderStatus, event: OrderEvent, actor: Actor): boolean {
  const t = transitions[event];
  return t.from.includes(from) && t.actors.includes(actor);
}

export function nextStatus(from: OrderStatus, event: OrderEvent, actor: Actor): OrderStatus {
  const t = transitions[event];
  if (!t.from.includes(from)) throw new TransitionError(`Cannot ${event.replace(/_/g, ' ')} while the order is ${label(from).toLowerCase()}.`);
  if (!t.actors.includes(actor)) throw new TransitionError(`Only the ${t.actors.join(' or ')} can do this.`);
  return t.to;
}

export function availableEvents(from: OrderStatus, actor: Actor): OrderEvent[] {
  return (Object.keys(transitions) as OrderEvent[]).filter((e) => canTransition(from, e, actor));
}

interface StatusMeta { label: string; turn: Turn; note: string; phase: 'booking' | 'production' | 'delivery' | 'side' }

export const statusMeta: Record<OrderStatus, StatusMeta> = {
  paid_protected: { label: 'Paid, protected', turn: 'maker', note: 'Maker confirms within the confirmation window.', phase: 'booking' },
  confirmed: { label: 'Confirmed', turn: 'designer', note: 'Send fabric or approve sourcing.', phase: 'booking' },
  fabric_in_transit: { label: 'Fabric in transit', turn: 'none', note: 'Fabric is on its way to the maker.', phase: 'booking' },
  fabric_received: { label: 'Fabric received', turn: 'maker', note: 'Maker counts and posts a photo. Shortfalls are flagged now.', phase: 'booking' },
  sampling: { label: 'Sampling', turn: 'maker', note: 'Pre-production sample being made.', phase: 'production' },
  sample_ready: { label: 'Sample ready', turn: 'designer', note: 'Approve the sample or ask for changes.', phase: 'production' },
  changes_requested: { label: 'Changes requested', turn: 'maker', note: 'Sample sent back with notes.', phase: 'production' },
  sample_approved: { label: 'Sample approved', turn: 'maker', note: 'Full run can start. The sample is the quality reference.', phase: 'production' },
  in_production: { label: 'In production', turn: 'maker', note: 'Stage photos at agreed points.', phase: 'production' },
  quality_check: { label: 'Quality check', turn: 'maker', note: 'Checked against the sample; pieces counted.', phase: 'production' },
  ready_to_send: { label: 'Ready to send', turn: 'maker', note: 'Packed photo and final count posted.', phase: 'production' },
  dispatched: { label: 'Dispatched', turn: 'none', note: 'Tracking is on the thread.', phase: 'delivery' },
  delivered: { label: 'Delivered', turn: 'designer', note: 'Inspect within the window. Silence counts as accepted.', phase: 'delivery' },
  accepted: { label: 'Accepted', turn: 'designer', note: 'Leave a vouch or review.', phase: 'delivery' },
  reviewed: { label: 'Reviewed', turn: 'none', note: 'Saved to My Book.', phase: 'delivery' },
  closed: { label: 'Closed', turn: 'none', note: 'Record kept. Reorder from My Book.', phase: 'delivery' },
  maker_not_confirmed: { label: 'Maker did not confirm', turn: 'designer', note: 'Pick the next quote or take a full refund.', phase: 'side' },
  declined_by_maker: { label: 'Declined by maker', turn: 'designer', note: 'Pick another quote. Full refund.', phase: 'side' },
  problem_reported: { label: 'Problem reported', turn: 'maker', note: 'Maker replies with a fix.', phase: 'side' },
  fix_in_progress: { label: 'Fix in progress', turn: 'maker', note: 'Reprint or repair agreed, with a date.', phase: 'side' },
  with_threadline: { label: 'With Threadline', turn: 'threadline', note: 'Threadline decides from the order record.', phase: 'side' },
  part_refunded: { label: 'Part refunded', turn: 'none', note: 'Order closes at the accepted quantity.', phase: 'side' },
  cancelled: { label: 'Cancelled', turn: 'none', note: 'What comes back depends on the stage.', phase: 'side' },
};

export const label = (s: OrderStatus) => statusMeta[s].label;
export const whoseTurn = (s: OrderStatus): Turn => statusMeta[s].turn;
export const isActive = (s: OrderStatus) => !['closed', 'cancelled', 'reviewed', 'part_refunded'].includes(s);

/**
 * The 12 production stages from the brief, shown as the Order Thread timeline. Each maps to
 * the order statuses that complete it.
 */
export const timeline: { key: string; label: string; doneWhen: OrderStatus[] }[] = [
  { key: 'confirmed', label: 'Order confirmed', doneWhen: ['confirmed'] },
  { key: 'advance', label: 'Advance payment', doneWhen: ['confirmed'] },
  { key: 'fabric', label: 'Fabric and material', doneWhen: ['fabric_received', 'sampling'] },
  { key: 'sample', label: 'Pre-production sample', doneWhen: ['sample_ready'] },
  { key: 'sample_approval', label: 'Sample approval', doneWhen: ['sample_approved'] },
  { key: 'production', label: 'Production', doneWhen: ['quality_check'] },
  { key: 'qc', label: 'Quality check', doneWhen: ['ready_to_send'] },
  { key: 'dispatch', label: 'Dispatch', doneWhen: ['dispatched'] },
  { key: 'delivery', label: 'Delivery', doneWhen: ['delivered'] },
  { key: 'inspection', label: 'Inspection', doneWhen: ['accepted', 'part_refunded'] },
  { key: 'complete', label: 'Order complete', doneWhen: ['reviewed', 'closed'] },
];

const ORDER: OrderStatus[] = ['paid_protected', 'confirmed', 'fabric_in_transit', 'fabric_received', 'sampling', 'sample_ready', 'changes_requested', 'sample_approved', 'in_production', 'quality_check', 'ready_to_send', 'dispatched', 'delivered', 'problem_reported', 'fix_in_progress', 'with_threadline', 'accepted', 'part_refunded', 'reviewed', 'closed'];

/** Progress index of a status along the main path (side states map to their position). */
export function progressIndex(s: OrderStatus): number {
  const i = ORDER.indexOf(s);
  return i === -1 ? -1 : i;
}

/** Timeline step state for the UI: done / current / upcoming. */
export function timelineState(current: OrderStatus): { key: string; label: string; state: 'done' | 'current' | 'upcoming' }[] {
  const cur = progressIndex(current);
  let currentAssigned = false;
  return timeline.map((step) => {
    const doneAt = Math.min(...step.doneWhen.map(progressIndex).filter((i) => i >= 0));
    if (cur >= doneAt && current !== 'cancelled') return { ...step, state: 'done' as const };
    if (!currentAssigned && current !== 'cancelled') { currentAssigned = true; return { ...step, state: 'current' as const }; }
    return { ...step, state: 'upcoming' as const };
  });
}
