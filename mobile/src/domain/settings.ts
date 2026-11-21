/**
 * Configurable business rules. The IA marks many of these as guesses ("Orange: a number we
 * guessed — test it in interviews") or open decisions. Nothing here is a confirmed policy.
 * Ops can edit every value from the web dashboard; the app always reads the live value.
 */
export type SettingStatus = 'open' | 'guessed' | 'proposed' | 'prototype' | 'confirmed';

export interface BusinessSettings {
  /** Open decision. null = not set; UI shows "[FEE %]". Sandbox uses demoPlatformFeePct. */
  platformFeePct: number | null;
  repeatFeePct: number | null;
  managedFeePct: number | null;
  /** Used only in sandbox/test payments when the real fee is not set, always labelled. */
  demoPlatformFeePct: number;
  demoRepeatFeePct: number;
  demoManagedFeePct: number;
  gstOnFeePct: number;
  firstOrderFeeWaived: boolean;
  proPlanEnabled: boolean;

  quoteValidityDays: number;
  quotesTargetCount: number;
  quotesWindowHours: number;
  opsCallAfterHours: number;
  makerConfirmHours: number;
  makerConfirmCallAtHours: number;
  quoteLockMinutes: number;
  draftRetentionDays: number;

  advanceMaxPct: number;
  stagedSplit: { advancePct: number; samplePct: number; deliveryPct: number };

  inspectionWindowHours: number;
  inspectionWindowLargeHours: number;
  inspectionLargeThresholdPcs: number;
  problemReportDays: number;
  makerDisputeReplyHours: number;
  opsDecisionWorkingDays: number;
  payoutSlaHours: number;
  freeSampleRevisions: number;
  makerQuietNudgeDays: [number, number, number];

  shortlistMin: number;
  shortlistMax: number;
  maxExternalVouches: number;
  budgetCheckMinDataPoints: number;
  quietHours: { start: string; end: string };
  demoCity: string;
  features: { projectMode: boolean; promotions: boolean; whatsapp: boolean; translation: boolean; managed: boolean };
}

export const defaultSettings: BusinessSettings = {
  platformFeePct: null,
  repeatFeePct: null,
  managedFeePct: null,
  demoPlatformFeePct: 5,
  demoRepeatFeePct: 3,
  demoManagedFeePct: 12,
  gstOnFeePct: 18,
  firstOrderFeeWaived: true,
  proPlanEnabled: false,

  quoteValidityDays: 7,
  quotesTargetCount: 3,
  quotesWindowHours: 24,
  opsCallAfterHours: 72,
  makerConfirmHours: 24,
  makerConfirmCallAtHours: 18,
  quoteLockMinutes: 30,
  draftRetentionDays: 90,

  advanceMaxPct: 30,
  stagedSplit: { advancePct: 30, samplePct: 30, deliveryPct: 40 },

  inspectionWindowHours: 48,
  inspectionWindowLargeHours: 72,
  inspectionLargeThresholdPcs: 100,
  problemReportDays: 3,
  makerDisputeReplyHours: 48,
  opsDecisionWorkingDays: 3,
  payoutSlaHours: 48,
  freeSampleRevisions: 1,
  makerQuietNudgeDays: [4, 5, 6],

  shortlistMin: 3,
  shortlistMax: 5,
  maxExternalVouches: 10,
  budgetCheckMinDataPoints: 5,
  quietHours: { start: '21:00', end: '08:00' },
  demoCity: 'Jaipur',
  features: { projectMode: false, promotions: false, whatsapp: false, translation: false, managed: true },
};

/** Provenance of every value, shown in the Ops settings editor. */
export const settingStatus: Partial<Record<keyof BusinessSettings, { status: SettingStatus; note: string }>> = {
  platformFeePct: { status: 'open', note: 'Platform fee level is an open decision (IA: Open decisions).' },
  repeatFeePct: { status: 'open', note: 'Repeat orders get a lower fee; level not decided.' },
  managedFeePct: { status: 'open', note: 'Managed fee not decided.' },
  demoPlatformFeePct: { status: 'prototype', note: 'Sandbox only. Shown with a test label.' },
  firstOrderFeeWaived: { status: 'proposed', note: 'First order: platform fee waived (IA flow 08).' },
  proPlanEnabled: { status: 'open', note: 'Pro plan at all, or only Managed as the premium?' },
  quoteValidityDays: { status: 'guessed', note: 'IA orange: valid 7 days.' },
  quotesWindowHours: { status: 'guessed', note: 'IA orange: 3 quotes in 24h.' },
  opsCallAfterHours: { status: 'guessed', note: 'Edge cases: after 72h with none, a person calls.' },
  makerConfirmHours: { status: 'guessed', note: 'IA orange: maker confirms within 24h.' },
  advanceMaxPct: { status: 'guessed', note: 'IA orange: material advance up to 30%.' },
  stagedSplit: { status: 'prototype', note: 'Website: "the split between stages is a working assumption".' },
  inspectionWindowHours: { status: 'guessed', note: 'IA: inspect 48h, 72h above 100 pieces. Status map says 3 days — conflict.' },
  problemReportDays: { status: 'proposed', note: 'Problem screen: report within 3 days of delivery.' },
  makerDisputeReplyHours: { status: 'guessed', note: 'IA: maker responds within 48h.' },
  payoutSlaHours: { status: 'guessed', note: 'IA: payout within 48h; maker payments screen says 1 working day — conflict.' },
  freeSampleRevisions: { status: 'open', note: 'Edge cases: one free revision; sample rejected twice is Open.' },
  maxExternalVouches: { status: 'open', note: 'IA: "limited off-platform vouches" — limit not set.' },
  demoCity: { status: 'open', note: 'Demo city: Jaipur placeholder.' },
};

export function effectiveFeePct(s: BusinessSettings, kind: 'standard' | 'repeat' | 'managed'): { pct: number; isPlaceholder: boolean } {
  const real = kind === 'standard' ? s.platformFeePct : kind === 'repeat' ? s.repeatFeePct : s.managedFeePct;
  if (real != null) return { pct: real, isPlaceholder: false };
  const demo = kind === 'standard' ? s.demoPlatformFeePct : kind === 'repeat' ? s.demoRepeatFeePct : s.demoManagedFeePct;
  return { pct: demo, isPlaceholder: true };
}
