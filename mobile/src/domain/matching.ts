import type { BusinessSettings } from './settings';
import { trustFor, type Network, type TrustSummary, type TrustTier } from './trust';
import type { Brief, ID, MakerProfile, MatchReason, Vouch } from './types';

/**
 * Vouched shortlist (IA flow 07). Ranked by who you know has worked with them, then by fit.
 * Empty network falls back to friends of your circle, then Verified makers, and says so honestly.
 * Sponsored placement is never an input here (Growth: "never in vouched shortlists or request matching").
 */
export interface MatchCandidate {
  maker: MakerProfile;
  trust: TrustSummary;
  reason: MatchReason;
  reasonDetail: string;
  fit: string[];
  misfit: string[];
  score: number;
}

export interface MatchResult {
  shortlist: MatchCandidate[];
  /** True when nobody you know vouched for any match: UI must say so. */
  fellBack: TrustTier | null;
  /** Which line of the brief is narrowing the search, when fewer than shortlistMin fit. */
  narrowing: ('craft' | 'quantity' | 'capacity' | 'date' | 'price' | 'fabric')[];
  excludedCount: number;
}

const TIER_WEIGHT: Record<TrustTier, number> = { network_vouch: 3000, friend_of_circle: 2000, verified: 1000, none: 0 };

/** The craft or service in the brief must be one the maker does; making the same product is not enough. */
export function craftMatches(maker: MakerProfile, brief: Pick<Brief, 'category' | 'productType'>): boolean {
  const want = brief.category.toLowerCase();
  if (!want) return false;
  return maker.crafts.some((c) => c.toLowerCase() === want) || maker.services.some((c) => c.toLowerCase() === want);
}

export function matchMakers(args: {
  brief: Brief;
  makers: MakerProfile[];
  vouches: Vouch[];
  network: Network | null;
  designerUserId: ID;
  excludeMakerIds?: ID[];
  savedMakerIds?: ID[];
  settings: BusinessSettings;
  now?: Date;
}): MatchResult {
  const { brief, makers, vouches, network, settings } = args;
  const now = args.now ?? new Date();
  const narrowing = new Set<MatchResult['narrowing'][number]>();
  const candidates: MatchCandidate[] = [];
  let excluded = 0;

  for (const maker of makers) {
    if (args.excludeMakerIds?.includes(maker.id)) continue;
    if (maker.userId && maker.userId === args.designerUserId) continue; // never your own page
    if (maker.verificationStatus === 'unclaimed' || maker.verificationStatus === 'suspended') continue;
    if (!craftMatches(maker, brief)) { narrowing.add('craft'); excluded++; continue; }
    const misfit: string[] = [];
    const fit: string[] = [];
    if (maker.moq > brief.quantity) { narrowing.add('quantity'); excluded++; continue; }
    const free = maker.monthlyCapacityPcs - maker.capacityCommittedPcs;
    if (free < brief.quantity) { narrowing.add('capacity'); excluded++; continue; }
    if (brief.fabricSupply !== 'designer' && maker.fabricSourcing === 'none') { narrowing.add('fabric'); excluded++; continue; }

    fit.push(`MOQ ${maker.moq} pcs`, `${free} pcs free this month`);
    if (brief.deadline) {
      const days = Math.floor((new Date(brief.deadline).getTime() - now.getTime()) / 86400000);
      if (maker.leadTimeDays > days) { misfit.push(`Lead time ${maker.leadTimeDays} days is past your date`); narrowing.add('date'); }
      else fit.push(`${maker.leadTimeDays} days lead time`);
    }
    if (brief.targetPricePaise && maker.priceMinPaise > brief.targetPricePaise) { misfit.push('Usual price is above your target'); narrowing.add('price'); }

    const trust = trustFor(maker, vouches, network);
    let reason: MatchReason;
    let reasonDetail: string;
    if (trust.tier === 'network_vouch') {
      reason = 'network_vouch';
      const names = trust.fromPeople.length;
      reasonDetail = trust.myVouch ? 'You vouched for them' : `Vouched by ${names} ${names === 1 ? 'person' : 'people'} you know`;
    } else if (trust.tier === 'friend_of_circle') {
      reason = 'friend_of_circle';
      reasonDetail = `Vouched by ${trust.fromFriends.length} in friends' circles`;
    } else if (trust.verified) {
      reason = 'verified';
      reasonDetail = 'Verified only. No one you know has worked with them yet';
    } else continue; // New makers only reach designers through vouches or direct choice.
    if (args.savedMakerIds?.includes(maker.id)) fit.push('In your My Book');

    const score = TIER_WEIGHT[trust.tier] + trust.fromPeople.length * 100 + trust.orderBackedCount * 40 + maker.ordersCompleted * 5 - misfit.length * 300 + (maker.ratingAvg ?? 0) * 10;
    candidates.push({ maker, trust, reason, reasonDetail, fit, misfit, score });
  }

  candidates.sort((a, b) => b.score - a.score);
  const shortlist = candidates.slice(0, settings.shortlistMax);
  const hasNetwork = shortlist.some((c) => c.reason === 'network_vouch');
  const fellBack: TrustTier | null = shortlist.length === 0 ? null : hasNetwork ? null : shortlist[0].reason === 'friend_of_circle' ? 'friend_of_circle' : 'verified';
  return {
    shortlist,
    fellBack,
    narrowing: shortlist.length < settings.shortlistMin ? [...narrowing] : [],
    excludedCount: excluded,
  };
}

/** Maker side: "Why this reached you". */
export function whyReached(maker: MakerProfile, brief: Brief, trust: TrustSummary): string[] {
  const out: string[] = [];
  if (craftMatches(maker, brief)) out.push(`${brief.category} is your craft`);
  out.push(`${brief.quantity} pieces is above your minimum of ${maker.moq}`);
  out.push(`You have ${maker.monthlyCapacityPcs - maker.capacityCommittedPcs} pieces free this month`);
  if (trust.tier === 'network_vouch' || trust.tier === 'friend_of_circle') out.push('Someone in their circle vouched for you');
  return out;
}

export const narrowingCopy: Record<MatchResult['narrowing'][number], string> = {
  craft: 'Few makers do this craft yet',
  quantity: 'Your quantity is below most makers’ minimum',
  capacity: 'Makers are short of capacity this month',
  date: 'Your deadline is tight for most makers',
  price: 'Your target price is below most makers’ usual price',
  fabric: 'Few makers source fabric for this',
};
