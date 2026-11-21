import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory AsyncStorage so the real store runs under Node.
vi.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map<string, string>();
  return { default: { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), removeItem: async (k: string) => void m.delete(k) } };
});
vi.mock('../../backend', () => ({ backendMode: 'local', LOCAL_LATENCY_MS: 0, DEV_OTP: '123456', googleConfigured: false, supabaseConfig: { url: '', anonKey: '' } }));

import { balances } from '@/domain/ledger';
import { rupees } from '@/domain/money';
import { getDb, resetDb } from '../../local/store';
import { demoSignIn } from '../auth';
import { myBook, searchMakers, vouchForMaker } from '../designer';
import { sendMessage, startConversation } from '../messages';
import {
  approveSample, bookAndPay, bookingPreview, demoActAsMaker, getBrief, getOrder, inspectDelivery, leaveReview, markFabricSent,
  reportProblem, resolveProblem, saveBriefDraft, sendBrief, sendReorder, shortlistFor,
} from '../orders';

const brief = {
  title: 'Block-printed kurtas', category: 'Block printing', productType: 'Kurta', quantity: 100, sizes: { S: 30, M: 40, L: 30 },
  spec: { fabric: 'Cotton mul', colours: 2 }, targetPricePaise: rupees(220), deadline: new Date(Date.now() + 40 * 86400000).toISOString(),
  fabricSupply: 'designer' as const, hasTechPack: false, runMode: 'self' as const,
};

beforeEach(async () => { await resetDb(); });

describe('designer journey: brief to completed order', () => {
  it('runs end to end with consistent money and records', async () => {
    await demoSignIn('u_naina');
    const id = await saveBriefDraft(undefined, brief);
    const sl = await shortlistFor(id);
    expect(sl.shortlist.length).toBeGreaterThanOrEqual(3);
    expect(sl.shortlist[0].reason).toBe('network_vouch'); // Imran, vouched by Meher (Naina's circle)
    expect(sl.shortlist.every((c) => c.maker.userId !== 'u_naina')).toBe(true); // never her own embroidery page
    const picks = sl.shortlist.slice(0, 3);
    await sendBrief(id, picks.map((c) => c.maker.id), Object.fromEntries(picks.map((c) => [c.maker.id, { reason: c.reason, detail: c.reasonDetail }])));

    await demoActAsMaker({ kind: 'quote', briefId: id, makerId: picks[0].maker.id, pricePerPiece: 180 });
    await demoActAsMaker({ kind: 'quote', briefId: id, makerId: picks[1].maker.id, pricePerPiece: 190 });
    await demoActAsMaker({ kind: 'decline', briefId: id, makerId: picks[2].maker.id });
    const b = await getBrief(id);
    expect(b.makers.map((m) => m.maker.id)).not.toContain(picks[2].maker.id); // declines never shown
    expect(b.makers.filter((m) => m.quote).every((m) => m.quote!.isComplete)).toBe(true);

    const q = b.makers[0].quote!;
    const prev = await bookingPreview(q.id);
    expect(prev.fees.rule).toBe('first_order_waived');
    expect(prev.fees.feePaise).toBe(0);
    await expect(bookAndPay(q.id, { advanceApproved: true, method: 'upi', upiId: 'fail@test' })).rejects.toThrow(/No money has left/);
    const orderId = await bookAndPay(q.id, { advanceApproved: true, method: 'upi', upiId: 'naina@okbank' });

    await demoActAsMaker({ kind: 'confirm', orderId });
    let o = await getOrder(orderId);
    expect(o.order.status).toBe('confirmed');
    expect(o.balances.released).toBe(o.schedule.advance);
    await markFabricSent(orderId, 'Sent by courier');
    for (const k of ['fabric_received', 'start_sampling', 'submit_sample'] as const) await demoActAsMaker({ kind: k, orderId });
    await approveSample(orderId);
    for (const k of ['start_production', 'start_qc', 'qc_passed', 'dispatch', 'deliver'] as const) await demoActAsMaker({ kind: k, orderId });
    o = await getOrder(orderId);
    expect(o.order.status).toBe('delivered');

    await expect(inspectDelivery(orderId, { faulty: 4 })).rejects.toThrow(/what is wrong/);
    await expect(inspectDelivery(orderId, { faulty: 4, problem: { type: 'quality', description: 'Indigo bled into the white ground', remedy: 'partial_refund', photos: ['a'] } })).rejects.toThrow(/2 photos/);
    const r = await inspectDelivery(orderId, { faulty: 4, problem: { type: 'quality', description: 'Indigo bled into the white ground', remedy: 'partial_refund', photos: ['a', 'b'] } });
    expect(r.frozen).toBeGreaterThan(0);
    o = await getOrder(orderId);
    expect(o.order.status).toBe('problem_reported');
    expect(o.balances.frozen).toBe(r.frozen);
    await demoActAsMaker({ kind: 'reply_problem', orderId });
    await resolveProblem(o.disputes[0].id, 'refund');
    o = await getOrder(orderId);
    expect(o.order.status).toBe('accepted');
    expect(o.balances.refunded).toBe(r.frozen);
    const bal = balances(getDb().transactions.filter((t) => t.orderId === orderId));
    expect(bal.released + bal.refunded + bal.held + bal.frozen).toBe(bal.total);
    expect(bal.held + bal.frozen).toBe(0);

    await leaveReview(orderId, 5, 'Lovely print');
    o = await getOrder(orderId);
    expect(o.order.status).toBe('closed');

    const book = await myBook();
    expect(book.makers.some((m) => m.card.maker.id === picks[0].maker.id)).toBe(true);
    // Vouch after the order is order-backed.
    const existing = getDb().vouches.find((x) => x.voucherDesignerId === 'd_naina' && x.makerId === picks[0].maker.id);
    if (!existing) expect((await vouchForMaker(picks[0].maker.id, { line: 'Clean prints, honest about timing.' })).kind).toBe('order_backed');

    // Reorder goes straight to the same maker.
    const re = await sendReorder(orderId, { quantity: 120 });
    expect(getDb().briefMakers.filter((x) => x.briefId === re).map((x) => x.makerId)).toEqual([picks[0].maker.id]);
  });
});

describe('permissions and trust rules', () => {
  it('keeps briefs private and blocks self-dealing', async () => {
    await demoSignIn('u_naina');
    const id = await saveBriefDraft(undefined, brief);
    await expect(sendBrief(id, ['m_naina_emb'], {})).rejects.toThrow(/own maker page/);
    await expect(vouchForMaker('m_naina_emb', { line: 'My own lovely embroidery work' })).rejects.toThrow(/own maker page/);
    await demoSignIn('u_meher');
    await expect(getBrief(id)).rejects.toThrow(/not yours/);
  });

  it('hides phone numbers in pre-booking chat', async () => {
    await demoSignIn('u_naina');
    const cid = await startConversation('m_imran');
    await expect(sendMessage(cid, 'Call me on 98765 43210')).rejects.toThrow(/hidden until you book/);
    await sendMessage(cid, 'Do you print on chanderi?');
  });

  it('falls back honestly when the network is empty', async () => {
    await demoSignIn('u_rohan');
    const r = await searchMakers({ trust: 'network', crafts: ['Bandhani'] });
    expect(r.results.every((c) => c.trust.tier === 'network_vouch' || c.trust.tier === 'friend_of_circle')).toBe(true);
  });
});
