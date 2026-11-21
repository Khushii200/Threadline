import { describe, expect, it } from 'vitest';
import { budgetCheck } from '../budgetCheck';
import { chooseFeeRule, computeFees, releaseSchedule, validateSplit } from '../fees';
import { balances, cancellationRefund, inspectionHours, partAcceptance } from '../ledger';
import { matchMakers } from '../matching';
import { formatINR, groupIndian, rupees } from '../money';
import { availableEvents, nextStatus, timelineState, TransitionError } from '../orderMachine';
import { quoteFlags, quotePosition, quoteTotals } from '../quotes';
import { defaultSettings as S } from '../settings';
import { buildNetwork, trustFor, vouchBlocker } from '../trust';
import type { Brief, CircleMember, MakerProfile, Transaction, Vouch } from '../types';

const now = new Date('2026-11-21T10:00:00Z');
const iso = (d: string) => new Date(d).toISOString();

const brief: Brief = {
  id: 'b1', designerId: 'd-naina', title: 'Block-printed kurtas', category: 'Block printing', productType: 'Kurta',
  quantity: 100, sizes: {}, spec: { colours: 2 }, targetPricePaise: rupees(200), deadline: iso('2026-12-20'),
  fabricSupply: 'designer', hasTechPack: false, runMode: 'self', status: 'draft', isDemo: true, createdAt: iso('2026-11-20'), updatedAt: iso('2026-11-20'),
};

const maker = (o: Partial<MakerProfile>): MakerProfile => ({
  id: 'm', slug: 'm', businessName: 'M', businessType: 'printer', crafts: ['Block printing'], services: [], city: 'Jaipur', moq: 50,
  leadTimeDays: 21, priceMinPaise: rupees(140), priceMaxPaise: rupees(220), priceUnit: 'pc', monthlyCapacityPcs: 400, capacityCommittedPcs: 0,
  fabricSourcing: 'on_spec', languages: ['hi'], verificationStatus: 'verified', ordersCompleted: 3, isDemo: true, createdAt: iso('2026-01-01'), ...o,
});

describe('money', () => {
  it('formats Indian grouping', () => {
    expect(groupIndian(120000)).toBe('1,20,000');
    expect(formatINR(rupees(20160))).toBe('₹20,160');
    expect(formatINR(rupees(420.5))).toBe('₹420.50');
  });
});

describe('fees: maker receives the full quote, designer pays the fee separately', () => {
  it('waives the fee on the first order', () => {
    const rule = chooseFeeRule({ kind: 'standard', designerOrdersPlaced: 0 }, S);
    expect(rule).toBe('first_order_waived');
    const f = computeFees(rupees(20160), rule, S);
    expect(f.feePaise).toBe(0);
    expect(f.makerReceivesPaise).toBe(rupees(20160));
    expect(f.designerPaysPaise).toBe(rupees(20160));
  });
  it('charges a lower repeat fee than standard and marks undecided fees as placeholders', () => {
    const std = computeFees(rupees(10000), 'standard', S);
    const rep = computeFees(rupees(10000), chooseFeeRule({ kind: 'repeat', designerOrdersPlaced: 3 }, S), S);
    expect(rep.feePaise).toBeLessThan(std.feePaise);
    expect(std.isPlaceholder).toBe(true);
    expect(std.makerReceivesPaise).toBe(rupees(10000));
    expect(std.designerPaysPaise).toBe(rupees(10000) + std.feePaise + std.gstOnFeePaise);
  });
  it('uses the real fee once Ops sets it', () => {
    const f = computeFees(rupees(10000), 'standard', { ...S, platformFeePct: 4 });
    expect(f.isPlaceholder).toBe(false);
    expect(f.feePaise).toBe(rupees(400));
  });
  it('splits 30/30/40 exactly as the prototype (₹20,160 → 6,048 / 6,048 / 8,064)', () => {
    expect(releaseSchedule(rupees(20160), 'staged', S.stagedSplit, true)).toEqual({ advance: rupees(6048), sample: rupees(6048), delivery: rupees(8064) });
    expect(releaseSchedule(rupees(20160), 'staged', S.stagedSplit, false)).toEqual({ advance: 0, sample: rupees(12096), delivery: rupees(8064) });
    expect(releaseSchedule(rupees(20160), 'full', S.stagedSplit, true).delivery).toBe(rupees(20160));
  });
  it('rejects an advance above the configured maximum', () => {
    expect(validateSplit({ advancePct: 40, samplePct: 20, deliveryPct: 40 }, S)).toMatch(/at most 30%/);
  });
});

describe('quotes', () => {
  const lines = { pricePerPiecePaise: rupees(178), fabricCostPaise: 0, sampleCostPaise: 0, deliveryCostPaise: 0, otherCharges: [], gstRatePct: 5 };
  it('computes landed cost per piece', () => {
    const t = quoteTotals(lines, 100);
    expect(t.subtotalPaise).toBe(rupees(17800));
    expect(t.totalPaise).toBe(rupees(18690));
    expect(t.landedPerPiecePaise).toBe(rupees(186.9));
  });
  it('flags incomplete quotes and differences from the brief', () => {
    const flags = quoteFlags({ ...lines, inclusions: [], exclusions: [], leadTimeDays: 40, moq: 50, quantity: 100, validUntil: iso('2026-11-28') }, brief, now);
    expect(flags.some((f) => f.kind === 'incomplete' && /Inclusions/.test(f.message))).toBe(true);
    expect(flags.some((f) => /deadline/.test(f.message))).toBe(true);
  });
  it('reports position among quotes', () => {
    expect(quotePosition(200, [210, 190, 200, 250])).toEqual({ rank: 2, of: 4 });
  });
});

describe('order state machine', () => {
  it('only the maker can confirm, and only from paid', () => {
    expect(nextStatus('paid_protected', 'maker_confirm', 'maker')).toBe('confirmed');
    expect(() => nextStatus('paid_protected', 'maker_confirm', 'designer')).toThrow(TransitionError);
    expect(() => nextStatus('in_production', 'maker_confirm', 'maker')).toThrow(TransitionError);
  });
  it('designer approves or requests changes on a ready sample', () => {
    expect(availableEvents('sample_ready', 'designer')).toEqual(expect.arrayContaining(['approve_sample', 'request_changes']));
    expect(availableEvents('sample_ready', 'maker')).not.toContain('approve_sample');
  });
  it('builds a timeline with exactly one current step', () => {
    const t = timelineState('sample_ready');
    expect(t.filter((s) => s.state === 'current')).toHaveLength(1);
    expect(t.find((s) => s.key === 'sample')?.state).toBe('done');
  });
});

describe('ledger', () => {
  const tx = (type: Transaction['type'], amount: number, i: number): Transaction => ({ id: `t${i}`, orderId: 'o', type, amountPaise: rupees(amount), reason: '', actorId: 'x', isTest: true, createdAt: `2026-11-2${i}T00:00:00Z` });
  it('derives balances and freezes only the disputed part', () => {
    const b = balances([tx('hold', 20160, 1), tx('release_advance', 6048, 2), tx('release_sample', 6048, 3)]);
    expect(b.held).toBe(rupees(8064));
    const pa = partAcceptance({ agreedTotalPaise: rupees(20160), quantity: 100 }, b.held, 4);
    expect(pa.frozen).toBe(rupees(806.4));
    expect(pa.release + pa.frozen).toBe(b.held);
  });
  it('refunds everything before maker confirmation', () => {
    const b = balances([tx('hold', 20160, 1)]);
    expect(cancellationRefund({ status: 'paid_protected' }, b)).toEqual({ refund: rupees(20160), makerKeeps: 0, settled: true });
  });
  it('uses the larger inspection window above the threshold', () => {
    expect(inspectionHours(100, S)).toBe(48);
    expect(inspectionHours(101, S)).toBe(72);
  });
});

describe('trust and matching', () => {
  const members: CircleMember[] = [
    { id: '1', circleId: 'pune', profileId: 'd-naina', profileKind: 'designer', role: 'member', joinedAt: iso('2026-10-01') },
    { id: '2', circleId: 'pune', profileId: 'd-meher', profileKind: 'designer', role: 'member', joinedAt: iso('2026-10-01') },
    { id: '3', circleId: 'nid', profileId: 'd-meher', profileKind: 'designer', role: 'member', joinedAt: iso('2026-10-01') },
    { id: '4', circleId: 'nid', profileId: 'd-tara', profileKind: 'designer', role: 'member', joinedAt: iso('2026-10-01') },
  ];
  const net = buildNetwork('d-naina', members);
  const v = (id: string, by: string, m: string, kind: Vouch['kind'] = 'external'): Vouch => ({ id, voucherDesignerId: by, makerId: m, kind, line: '', strengths: [], status: 'active', createdAt: iso('2026-11-01') });
  const imran = maker({ id: 'imran', businessName: 'Imran Prints', userId: 'u-imran' });
  const chhipa = maker({ id: 'chhipa', businessName: 'Chhipa' });
  const verifiedOnly = maker({ id: 'ver', businessName: 'Verified Co' });
  const newMaker = maker({ id: 'new', verificationStatus: 'new' });
  const vouches = [v('v1', 'd-meher', 'imran', 'order_backed'), v('v2', 'd-tara', 'chhipa')];

  it('builds people and friends-of-circle', () => {
    expect([...net.people]).toEqual(['d-meher']);
    expect([...net.friendsOfCircle]).toEqual(['d-tara']);
    expect(trustFor(imran, vouches, net).tier).toBe('network_vouch');
    expect(trustFor(chhipa, vouches, net).tier).toBe('friend_of_circle');
  });

  it('ranks network → friends → verified, and never includes unvouched New makers or your own page', () => {
    const r = matchMakers({ brief, makers: [verifiedOnly, chhipa, imran, newMaker, maker({ id: 'mine', userId: 'u-naina' })], vouches, network: net, designerUserId: 'u-naina', settings: S, now });
    expect(r.shortlist.map((c) => c.maker.id)).toEqual(['imran', 'chhipa', 'ver']);
    expect(r.fellBack).toBeNull();
  });

  it('falls back honestly when no one you know vouched', () => {
    const r = matchMakers({ brief, makers: [verifiedOnly], vouches: [], network: net, designerUserId: 'u-naina', settings: S, now });
    expect(r.fellBack).toBe('verified');
    expect(r.narrowing.length).toBeGreaterThanOrEqual(0);
  });

  it('excludes makers below capacity or above MOQ and reports the narrowing line', () => {
    const r = matchMakers({ brief, makers: [maker({ id: 'big', moq: 500 }), maker({ id: 'full', capacityCommittedPcs: 380 })], vouches: [], network: net, designerUserId: 'u', settings: S, now });
    expect(r.shortlist).toHaveLength(0);
    expect(r.narrowing).toEqual(expect.arrayContaining(['quantity', 'capacity']));
  });

  it('blocks self-vouching, duplicates and external vouches beyond the limit', () => {
    expect(vouchBlocker({ id: 'd-imran', userId: 'u-imran' }, imran, [], 10, 'external')).toMatch(/own maker page/);
    expect(vouchBlocker({ id: 'd-meher', userId: 'u-meher' }, imran, vouches, 10, 'external')).toMatch(/already/);
    expect(vouchBlocker({ id: 'd-x', userId: 'u-x' }, imran, [], 0, 'external')).toMatch(/up to 0/);
  });
});

describe('budget check never invents prices', () => {
  it('is unavailable without enough data', () => {
    const r = budgetCheck({ ...brief, fabricSupply: 'maker_on_spec' }, [], [], S);
    expect(r.status).toBe('unavailable');
    expect(r.lowPaise).toBeUndefined();
  });
  it('flags an unrealistic budget with alternatives when data supports it', () => {
    const points = [150, 170, 180, 190, 200, 210, 230].map((r) => ({ category: 'Block printing', landedPerPiecePaise: rupees(r), quantity: 100, fabricIncluded: false, source: 'quote' as const }));
    const r = budgetCheck({ ...brief, targetPricePaise: rupees(120) }, points, [], S);
    expect(r.status).toBe('unrealistic');
    expect(r.suggestions.length).toBeGreaterThan(0);
  });
});

describe('matching requires the craft', () => {
  it('does not shortlist a maker who only makes the same product', () => {
    const chikan = maker({ id: 'chikan', crafts: ['Chikankari'], services: ['Kurta'] });
    const r = matchMakers({ brief, makers: [chikan], vouches: [], network: null, designerUserId: 'u', settings: S, now });
    expect(r.shortlist).toHaveLength(0);
    expect(r.narrowing).toContain('craft');
  });
});
