import { describe, expect, it } from 'vitest';
import { balances } from '@/domain/ledger';
import { buildSeed } from '../seed';

const db = buildSeed(new Date('2026-11-21T10:00:00Z'));

describe('demo seed obeys the business rules', () => {
  it('flags every person and transaction as demo/test', () => {
    expect(db.users.every((u) => u.isDemo)).toBe(true);
    expect(db.transactions.every((t) => t.isTest)).toBe(true);
    expect(db.payments.every((p) => p.isTest && p.gateway === 'sandbox')).toBe(true);
  });

  it('never has negative balances and never pays out more than was held', () => {
    for (const o of db.orders) {
      const b = balances(db.transactions.filter((t) => t.orderId === o.id));
      expect(b.held).toBeGreaterThanOrEqual(0);
      expect(b.frozen).toBeGreaterThanOrEqual(0);
      expect(b.released + b.refunded + b.held + b.frozen).toBe(b.total);
      expect(b.total).toBe(o.agreedTotalPaise);
    }
  });

  it('only has order-backed vouches for real closed orders between the same people', () => {
    for (const v of db.vouches.filter((x) => x.kind === 'order_backed')) {
      const o = db.orders.find((x) => x.id === v.orderId);
      expect(o, v.id).toBeDefined();
      expect(o!.designerId).toBe(v.voucherDesignerId);
      expect(o!.makerId).toBe(v.makerId);
      expect(['closed', 'reviewed', 'accepted']).toContain(o!.status);
    }
  });

  it('has no self-vouches and reviews only on Threadline orders', () => {
    for (const v of db.vouches) {
      const d = db.designerProfiles.find((x) => x.id === v.voucherDesignerId)!;
      const m = db.makerProfiles.find((x) => x.id === v.makerId)!;
      expect(m.userId === undefined || m.userId !== d.userId).toBe(true);
    }
    for (const r of db.reviews) expect(db.orders.some((o) => o.id === r.orderId && o.designerId === r.designerId)).toBe(true);
  });

  it('never marks a maker Verified without passed checks', () => {
    for (const m of db.makerProfiles.filter((x) => x.verificationStatus === 'verified'))
      expect(db.verificationChecks.filter((c) => c.makerId === m.id && c.passed).length).toBeGreaterThanOrEqual(3);
  });

  it('has no sponsored content in the seed', () => {
    expect(db.posts.some((p) => p.isSponsored)).toBe(false);
  });
});

describe('seed briefs are internally consistent', () => {
  it('size splits add up to the quantity when given', () => {
    for (const b of db.briefs) {
      const sum = Object.values(b.sizes).reduce((a, n) => a + n, 0);
      if (sum) expect(sum, b.id).toBe(b.quantity);
    }
  });
});
