import { pctOf, splitByPct } from './money';
import { effectiveFeePct, type BusinessSettings } from './settings';
import type { OrderKind, Paise, PaymentPlan } from './types';

/**
 * Fee model (IA "Leakage" rule): the maker receives the FULL quote; the designer pays
 * Threadline's platform fee separately. Repeat orders get a lower fee. First order: waived.
 */
export type FeeRule = 'first_order_waived' | 'standard' | 'repeat' | 'managed' | 'trial_sample';

export interface FeeBreakdown {
  rule: FeeRule;
  feePct: number;
  feePaise: Paise;
  gstOnFeePaise: Paise;
  /** True when the fee level is not decided and a labelled sandbox value is used. */
  isPlaceholder: boolean;
  makerReceivesPaise: Paise;
  designerPaysPaise: Paise;
}

export function chooseFeeRule(input: { kind: OrderKind; designerOrdersPlaced: number }, s: BusinessSettings): FeeRule {
  if (input.kind === 'trial_sample') return 'trial_sample';
  if (input.kind === 'managed') return 'managed';
  if (input.kind === 'repeat') return 'repeat';
  if (s.firstOrderFeeWaived && input.designerOrdersPlaced === 0) return 'first_order_waived';
  return 'standard';
}

export function computeFees(quoteTotal: Paise, rule: FeeRule, s: BusinessSettings): FeeBreakdown {
  let feePct = 0;
  let isPlaceholder = false;
  if (rule === 'standard' || rule === 'repeat' || rule === 'managed') {
    const f = effectiveFeePct(s, rule);
    feePct = f.pct;
    isPlaceholder = f.isPlaceholder;
  }
  const feePaise = pctOf(quoteTotal, feePct);
  const gstOnFeePaise = pctOf(feePaise, s.gstOnFeePct);
  return {
    rule,
    feePct,
    feePaise,
    gstOnFeePaise,
    isPlaceholder,
    makerReceivesPaise: quoteTotal, // always the full quote
    designerPaysPaise: quoteTotal + feePaise + gstOnFeePaise,
  };
}

export interface ReleaseSchedule {
  advance: Paise;
  sample: Paise;
  delivery: Paise;
}

/**
 * Staged releases are tied to milestones: advance on maker confirmation (only if the designer
 * approved it), sample on sample approval, balance on delivery acceptance or window end.
 * If the designer declines the advance, its share moves to the sample release.
 * A full plan releases everything on delivery acceptance.
 */
export function releaseSchedule(
  total: Paise,
  plan: PaymentPlan,
  split: { advancePct: number; samplePct: number; deliveryPct: number },
  advanceApproved: boolean,
): ReleaseSchedule {
  if (plan === 'full') return { advance: 0, sample: 0, delivery: total };
  const [a, s, d] = splitByPct(total, [split.advancePct, split.samplePct, split.deliveryPct]);
  return advanceApproved ? { advance: a, sample: s, delivery: d } : { advance: 0, sample: a + s, delivery: d };
}

export function validateSplit(split: { advancePct: number; samplePct: number; deliveryPct: number }, s: BusinessSettings): string | null {
  const sum = split.advancePct + split.samplePct + split.deliveryPct;
  if (sum !== 100) return 'Stages must add up to 100%.';
  if (split.advancePct > s.advanceMaxPct) return `Material advance can be at most ${s.advanceMaxPct}%.`;
  return null;
}
