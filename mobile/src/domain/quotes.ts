import { pctOf } from './money';
import type { Brief, Paise, Quote, QuoteLines } from './types';

/** The fixed inclusions every maker states yes/no for, so quotes compare like for like. */
export const STANDARD_INCLUSIONS = ['Fabric', 'Pre-production sample', 'Printing / production', 'Stitching', 'Finishing and pressing', 'Quality check', 'Packing', 'Delivery to designer'] as const;

export interface QuoteTotals {
  productionPaise: Paise;
  otherPaise: Paise;
  subtotalPaise: Paise;
  gstPaise: Paise;
  totalPaise: Paise;
  landedPerPiecePaise: Paise;
}

export function quoteTotals(q: QuoteLines, quantity: number): QuoteTotals {
  const productionPaise = q.pricePerPiecePaise * quantity;
  const otherPaise = q.otherCharges.reduce((a, c) => a + c.amountPaise, 0);
  const subtotalPaise = productionPaise + q.fabricCostPaise + q.sampleCostPaise + q.deliveryCostPaise + otherPaise;
  const gstPaise = pctOf(subtotalPaise, q.gstRatePct);
  const totalPaise = subtotalPaise + gstPaise;
  return { productionPaise, otherPaise, subtotalPaise, gstPaise, totalPaise, landedPerPiecePaise: quantity > 0 ? Math.round(totalPaise / quantity) : 0 };
}

export type QuoteFlag =
  | { kind: 'incomplete'; message: string }
  | { kind: 'differs'; message: string };

/**
 * Incomplete quotes are never compared as if equivalent. Differences from the brief are flagged
 * per column (States sheet: "Differences from the brief are flagged in each column").
 */
export function quoteFlags(q: Pick<Quote, keyof QuoteLines | 'inclusions' | 'exclusions' | 'leadTimeDays' | 'moq' | 'quantity' | 'validUntil'>, brief: Brief, now = new Date()): QuoteFlag[] {
  const flags: QuoteFlag[] = [];
  if (q.pricePerPiecePaise <= 0) flags.push({ kind: 'incomplete', message: 'No price per piece' });
  if (q.leadTimeDays <= 0) flags.push({ kind: 'incomplete', message: 'No completion time' });
  if (q.inclusions.length === 0) flags.push({ kind: 'incomplete', message: 'Inclusions not stated' });
  const fabricIncluded = q.inclusions.includes('Fabric');
  if (brief.fabricSupply !== 'designer' && !fabricIncluded && q.fabricCostPaise === 0)
    flags.push({ kind: 'incomplete', message: 'Fabric not priced' });
  if (!q.inclusions.includes('Delivery to designer') && q.deliveryCostPaise === 0 && !q.exclusions.includes('Delivery to designer'))
    flags.push({ kind: 'incomplete', message: 'Delivery not stated' });

  if (q.quantity !== brief.quantity) flags.push({ kind: 'differs', message: `Quoted for ${q.quantity} pcs, brief is ${brief.quantity}` });
  if (q.moq > brief.quantity) flags.push({ kind: 'differs', message: `MOQ ${q.moq} is above your ${brief.quantity} pcs` });
  if (brief.deadline) {
    const finish = new Date(now.getTime() + q.leadTimeDays * 86400000);
    if (finish > new Date(brief.deadline)) flags.push({ kind: 'differs', message: 'Finishes after your deadline' });
  }
  if (brief.targetPricePaise) {
    const landed = quoteTotals(q, q.quantity).landedPerPiecePaise;
    if (landed > brief.targetPricePaise) flags.push({ kind: 'differs', message: 'Above your target price' });
  }
  if (new Date(q.validUntil) < now) flags.push({ kind: 'differs', message: 'Quote has expired' });
  return flags;
}

export const isComplete = (flags: QuoteFlag[]) => !flags.some((f) => f.kind === 'incomplete');

/** For "Not chosen: see your position, for example 2nd lowest of 4". */
export function quotePosition(myLanded: Paise, allLanded: Paise[]): { rank: number; of: number } {
  const sorted = [...allLanded].sort((a, b) => a - b);
  return { rank: sorted.indexOf(myLanded) + 1, of: sorted.length };
}

export const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
