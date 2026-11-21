import type { BusinessSettings } from './settings';
import type { Order, Paise, Transaction } from './types';

/**
 * Protected payment ledger. Append-only; balances are always derived, never stored alone.
 *   hold / change_topup      → held
 *   release_*                → held → released (to maker)
 *   freeze                   → held → frozen (disputed part)
 *   unfreeze                 → frozen → held
 *   refund                   → frozen first, then held → refunded (to designer)
 *   fee                      → Threadline fee, tracked separately, never from the maker's amount
 */
export interface Balances { held: Paise; released: Paise; frozen: Paise; refunded: Paise; fee: Paise; total: Paise }

export function balances(txns: Transaction[]): Balances {
  const b: Balances = { held: 0, released: 0, frozen: 0, refunded: 0, fee: 0, total: 0 };
  for (const t of [...txns].sort((x, y) => x.createdAt.localeCompare(y.createdAt))) {
    switch (t.type) {
      case 'hold':
      case 'change_topup':
        b.held += t.amountPaise; b.total += t.amountPaise; break;
      case 'release_advance':
      case 'release_sample':
      case 'release_delivery':
      case 'release_prorata':
        b.held -= t.amountPaise; b.released += t.amountPaise; break;
      case 'freeze': b.held -= t.amountPaise; b.frozen += t.amountPaise; break;
      case 'unfreeze': b.frozen -= t.amountPaise; b.held += t.amountPaise; break;
      case 'refund': {
        const fromFrozen = Math.min(b.frozen, t.amountPaise);
        b.frozen -= fromFrozen; b.held -= t.amountPaise - fromFrozen; b.refunded += t.amountPaise; break;
      }
      case 'fee': b.fee += t.amountPaise; break;
      case 'adjustment': b.held += t.amountPaise; break;
    }
  }
  return b;
}

/** Invariant: money is never released or refunded beyond what is held. */
export function assertCanMove(b: Balances, amount: Paise, from: 'held' | 'frozen') {
  if (amount < 0) throw new Error('Amount must be positive.');
  if (b[from] < amount) throw new Error(`Only ${b[from]} paise ${from}; cannot move ${amount}.`);
}

/** Pieces with a problem: hold back the landed value of those pieces only, release the rest. */
export function partAcceptance(order: Pick<Order, 'agreedTotalPaise' | 'quantity'>, heldNow: Paise, faulty: number) {
  const perPiece = Math.round(order.agreedTotalPaise / order.quantity);
  const frozen = Math.min(heldNow, perPiece * faulty);
  return { frozen, release: heldNow - frozen, perPiece };
}

export function inspectionHours(quantity: number, s: BusinessSettings) {
  return quantity > s.inspectionLargeThresholdPcs ? s.inspectionWindowLargeHours : s.inspectionWindowHours;
}

/**
 * Cancellation: "before the maker confirms, you get everything back" is settled. After that the
 * rules are open — we return what is still held and flag the result as provisional.
 */
export function cancellationRefund(order: Pick<Order, 'status'>, b: Balances): { refund: Paise; makerKeeps: Paise; settled: boolean } {
  if (order.status === 'paid_protected' || order.status === 'maker_not_confirmed' || order.status === 'declined_by_maker')
    return { refund: b.held + b.frozen, makerKeeps: 0, settled: true };
  return { refund: b.held + b.frozen, makerKeeps: b.released, settled: false };
}
