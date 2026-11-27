import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map<string, string>();
  return { default: { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), removeItem: async (k: string) => void m.delete(k) } };
});
vi.mock('../../backend', () => ({ backendMode: 'local', LOCAL_LATENCY_MS: 0, DEV_OTP: '123456', googleConfigured: false, supabaseConfig: { url: '', anonKey: '' } }));


import { rupees } from '@/domain/money';
import { getDb, resetDb } from '../../local/store';
import { chooseRole, demoSignIn, requestOtp, verifyOtp } from '../auth';
import {
  addPortfolio, askQuestion, budgetQuoteDraft, claimablePages, claimPage, createPost, declineRequest, getRequest, growthStats, listRequests, makerOrder, makerPayments,
  markRequestOpened, publicMaker, saveMakerProfile, setPayoutAccount, submitQuote, uploadDocument,
} from '../maker';
import { answerQuestion, approveSample, bookAndPay, getBrief, getOrder, inspectDelivery, markFabricSent, saveBriefDraft, sendBrief } from '../orders';

beforeEach(async () => { await resetDb(); });

const brief = {
  title: 'Indigo kurtas', category: 'Block printing', productType: 'Kurta', quantity: 80, sizes: {}, spec: { fabric: 'Cotton mul', colours: 1 },
  targetPricePaise: rupees(210), deadline: new Date(Date.now() + 40 * 86400000).toISOString(), fabricSupply: 'designer' as const, hasTechPack: false, runMode: 'self' as const,
};

describe('cross-role loop: designer and maker on one database', () => {
  it('runs from request to paid-out order with each side using its own app', async () => {
    await demoSignIn('u_naina');
    const id = await saveBriefDraft(undefined, brief);
    await sendBrief(id, ['m_imran', 'm_chhipa'], { m_imran: { reason: 'network_vouch', detail: 'x' }, m_chhipa: { reason: 'network_vouch', detail: 'y' } });

    // Imran, signed in as himself.
    await demoSignIn('u_imran');
    const inbox = await listRequests();
    const row = inbox.find((r) => r.brief.id === id)!;
    expect(row.tab).toBe('new');
    await markRequestOpened(id);
    const req = await getRequest(id);
    expect(req.why.length).toBeGreaterThan(0);
    expect(req.connection).toMatch(/vouched for you/);
    await askQuestion(id, 'Is the mul pre-washed?');
    const draft = await budgetQuoteDraft(id);
    expect(Math.abs(draft.totals.landedPerPiecePaise - rupees(210))).toBeLessThan(200); // within ₹2 of her budget
    await submitQuote(id, draft.draft);
    expect((await listRequests()).find((r) => r.brief.id === id)!.tab).toBe('quoted');

    // Farida (Chhipa) declines — Naina must never see it.
    await demoSignIn('u_farida');
    await declineRequest(id, 'No capacity this month');

    await demoSignIn('u_naina');
    const b = await getBrief(id);
    expect(b.makers.map((m) => m.maker.id)).toEqual(['m_imran']);
    await answerQuestion(b.questions[0].q.id, 'Yes, washed twice.');
    const orderId = await bookAndPay(b.makers[0].quote!.id, { advanceApproved: true, method: 'upi', upiId: 'naina@okbank' });

    await demoSignIn('u_imran');
    await makerOrder.confirm(orderId);
    await demoSignIn('u_naina');
    await markFabricSent(orderId, 'Courier');
    await demoSignIn('u_imran');
    await expect(makerOrder.progress(orderId, 'fabric_received', 'Counted')).rejects.toThrow(/Count the fabric/);
    await makerOrder.progress(orderId, 'fabric_received', 'Counted 80', { count: 80 });
    await makerOrder.progress(orderId, 'start_sampling', 'Sampling');
    await expect(makerOrder.progress(orderId, 'start_production', 'Go')).rejects.toThrow(/approves the pre-production sample/);
    await makerOrder.progress(orderId, 'submit_sample', 'Sample ready', { photos: ['p1'] });
    await demoSignIn('u_naina');
    await approveSample(orderId);
    await demoSignIn('u_imran');
    await makerOrder.progress(orderId, 'start_production', 'Printing');
    await makerOrder.update(orderId, '40 of 80 printed', []);
    await expect(makerOrder.delay(orderId, new Date(Date.now() + 86400000).toISOString(), 'Vat resting')).rejects.toThrow(/later/);
    await makerOrder.progress(orderId, 'start_qc', 'QC');
    await makerOrder.progress(orderId, 'qc_passed', 'Packed', { count: 80 });
    await expect(makerOrder.dispatch(orderId, { carrier: 'Delhivery', number: 'X1' }, 79)).rejects.toThrow(/Count shows 79/);
    await makerOrder.dispatch(orderId, { carrier: 'Delhivery', number: 'X1' }, 80);

    await demoSignIn('u_naina');
    const { markDelivered } = await import('../orders');
    await markDelivered(orderId);
    await inspectDelivery(orderId, { faulty: 0 });

    await demoSignIn('u_imran');
    const pay = await makerPayments();
    const o = await getOrder(orderId);
    expect(o.balances.released).toBe(o.order.agreedTotalPaise); // full quote, nothing taken by the fee
    expect(pay.transactions.every((t) => t.txn.type !== 'fee')).toBe(true); // the fee is never shown as the maker's money
    expect((await listRequests()).find((r) => r.brief.id === id)!.tab).toBe('won');
  });

  it('blocks a maker acting on an order or request that is not theirs', async () => {
    await demoSignIn('u_farida');
    await expect(makerOrder.confirm('o_tara_1')).rejects.toThrow(/not yours/);
    await expect(getRequest('b_aisha_1')).resolves.toBeTruthy(); // was sent to Chhipa
    await expect(getRequest('b_tara_1')).rejects.toThrow(/not sent to you/);
  });
});

describe('maker onboarding and verification', () => {
  it('publishes as New, never Verified, and only with photos and payouts', async () => {
    await requestOtp('9811122233');
    await verifyOtp('123456');
    await chooseRole('maker', 'Sunita Devi');
    const profile = {
      businessName: 'Sunita Embroidery', ownerName: 'Sunita Devi', businessType: 'embroiderer' as const, crafts: ['Hand embroidery'], city: 'Lucknow',
      moq: 20, leadTimeDays: 25, priceMinPaise: rupees(300), priceMaxPaise: rupees(900), priceUnit: 'pc' as const, monthlyCapacityPcs: 150, fabricSourcing: 'none' as const,
    };
    await expect(saveMakerProfile(profile, undefined, true)).rejects.toThrow(/3 photos/);
    for (const c of ['Kurta yoke', 'Dupatta border', 'Sleeve detail']) await addPortfolio({ uri: `file://${c}`, caption: c });
    await expect(saveMakerProfile(profile, undefined, true)).rejects.toThrow(/UPI|bank/);
    await setPayoutAccount({ method: 'upi', upiId: 'sunita@oksbi', nameOnAccount: 'Sunita Devi' });
    await saveMakerProfile({ ...profile, verificationStatus: 'verified' } as never, undefined, true);
    let m = getDb().makerProfiles.find((x) => x.businessName === 'Sunita Embroidery')!;
    expect(m.verificationStatus).toBe('new');
    await uploadDocument({ docType: 'id', uri: 'f', fileName: 'id.pdf' });
    await uploadDocument({ docType: 'business_proof', uri: 'f', fileName: 'udyam.pdf' });
    m = getDb().makerProfiles.find((x) => x.businessName === 'Sunita Embroidery')!;
    expect(m.verificationStatus).toBe('pending');
    await expect(setPayoutAccount({ method: 'upi', upiId: 'other@okaxis', nameOnAccount: 'Sunita Devi' })).rejects.toThrow(/code/);
    await setPayoutAccount({ method: 'upi', upiId: 'other@okaxis', nameOnAccount: 'Sunita Devi' }, '123456');
    const pub = await publicMaker(m.slug);
    expect(JSON.stringify(pub)).not.toMatch(/9811122233|sunita@oksbi|other@okaxis/); // no private data on the public page
  });

  it('lets the invited maker claim the page a designer started', async () => {
    const phone = getDb().makerContacts.find((c) => c.makerId === 'm_shabana')!.phone!.replace('+91', '');
    await requestOtp(phone);
    await verifyOtp('123456');
    await chooseRole('maker', 'Shabana');
    const pages = await claimablePages();
    expect(pages.map((p) => p.maker.id)).toEqual(['m_shabana']);
    await claimPage('m_shabana');
    const m = getDb().makerProfiles.find((x) => x.id === 'm_shabana')!;
    expect(m.verificationStatus).toBe('new');
    expect(getDb().vouches.some((v) => v.makerId === 'm_shabana')).toBe(true); // Meher's vouch comes with the page
  });

  it('posts reach followers and growth stats are real', async () => {
    await demoSignIn('u_imran');
    await expect(createPost({ kind: 'swatch', title: 'New strike-offs' })).rejects.toThrow(/photo/);
    await createPost({ kind: 'swatch', title: 'New strike-offs', mediaUri: 'file://x', madeWithTags: ['Block printing'] });
    expect(getDb().notifications.some((n) => n.recipientProfileId === 'd_naina' && n.event === 'new_post')).toBe(true);
    const g = await growthStats();
    expect(g.stats.requests).toBeGreaterThan(0);
    expect(g.stats.followers).toBeGreaterThan(0);
  });
});


