import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map<string, string>();
  return { default: { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), removeItem: async (k: string) => void m.delete(k) } };
});
vi.mock('../../backend', () => ({ backendMode: 'local', LOCAL_LATENCY_MS: 0, DEV_OTP: '123456', googleConfigured: false, supabaseConfig: { url: '', anonKey: '' } }));

import { rupees } from '@/domain/money';
import { getDb, resetDb } from '../../local/store';
import { chooseRole, demoSignIn, requestOtp, verifyOtp } from '../../api/auth';
import { approveSample, bookAndPay, getBrief, markFabricSent, saveBriefDraft, sendBrief } from '../../api/orders';
import { waSend, waStart, waThread } from '../bot';
import { limitProblems, toCloudApi } from '../model';

beforeEach(async () => { await resetDb(); });

const say = (text: string, photos?: string[]) => waSend({ text, photos });
/** Taps a button or list row on the latest message that offers it, the way a maker would. */
async function tap(id: string) {
  const { messages } = await waThread();
  const m = [...messages].reverse().find((x) => x.dir === 'out' && (x.buttons?.some((b) => b.id === id) || x.list?.rows.some((r) => r.id === id)));
  if (!m) throw new Error(`No button ${id}. Last message: ${messages[messages.length - 1]?.text}`);
  const title = m.buttons?.find((b) => b.id === id)?.title ?? m.list!.rows.find((r) => r.id === id)!.title;
  await waSend({ payload: id, title });
}
const last = async () => { const { messages } = await waThread(); return messages[messages.length - 1]; };
const allOut = () => getDb().waMessages.filter((m) => m.dir === 'out');
const order = (id: string) => getDb().orders.find((o) => o.id === id)!;

describe('maker onboarding on WhatsApp', () => {
  it('sets up a page entirely in chat, published as New and never Verified', async () => {
    await requestOtp('9822233344');
    await verifyOtp('123456');
    await waStart();
    expect((await last()).text).toMatch(/your name/);
    await say('Ravi Kumar');
    expect((await last()).text).toMatch(/business or unit called/);
    await say('Ravi Screens');
    await tap('f:printer');
    await tap('f:Screen printing');
    await tap('f:done');
    await say('Surat');
    await say('50');
    await say('20 days');
    await say('₹120 - 300');
    await say('800');
    await tap('f:on_spec');
    await say('Tote run', ['file://1']);
    await say('Kurta print', ['file://2']);
    await say('Yardage', ['file://3']);
    await tap('f:done');
    await say('not a upi');
    expect((await last()).text).toMatch(/UPI ID/);
    await say('ravi@okaxis');
    await tap('f:same');

    const m = getDb().makerProfiles.find((x) => x.businessName === 'Ravi Screens')!;
    expect(m).toMatchObject({ businessType: 'printer', crafts: ['Screen printing'], city: 'Surat', moq: 50, leadTimeDays: 20, priceMinPaise: rupees(120), priceMaxPaise: rupees(300), monthlyCapacityPcs: 800, fabricSourcing: 'on_spec', verificationStatus: 'new' });
    expect(getDb().users.find((u) => u.id === m.userId)!.onboardedAt).toBeTruthy();
    expect((await last()).text).toMatch(/page is live/);
    expect((await last()).text).toContain(`/m/${m.slug}`);

    // Verification documents sent in chat move the page to pending, never to verified.
    await tap('pg:verify');
    await say('', ['file://aadhaar']);
    await say('', ['file://udyam']);
    expect(getDb().makerProfiles.find((x) => x.id === m.id)!.verificationStatus).toBe('pending');
  });

  it('lets an invited maker claim the page a designer started, with the vouch', async () => {
    const phone = getDb().makerContacts.find((c) => c.makerId === 'm_shabana')!.phone!.replace('+91', '');
    await requestOtp(phone);
    await verifyOtp('123456');
    await waStart();
    await say('Shabana');
    expect((await last()).text).toMatch(/Is this your business/);
    await tap('f:yes');
    const m = getDb().makerProfiles.find((x) => x.id === 'm_shabana')!;
    expect(m.verificationStatus).toBe('new');
    expect(getDb().vouches.some((v) => v.makerId === 'm_shabana')).toBe(true);
  });

  it('keeps a maker who chose the role in the app going from where they are', async () => {
    await requestOtp('9833344455');
    await verifyOtp('123456');
    await chooseRole('maker', 'Leela Devi');
    await waStart();
    expect((await last()).text).toMatch(/business or unit called/);
  });
});

describe('a whole order on WhatsApp', () => {
  it('runs from request to dispatch with the maker only replying in chat', async () => {
    await demoSignIn('u_naina');
    const bid = await saveBriefDraft(undefined, {
      title: 'Indigo kurtas', category: 'Block printing', productType: 'Kurta', quantity: 80, sizes: {}, spec: { fabric: 'Cotton mul', colours: 1 },
      targetPricePaise: rupees(230), deadline: new Date(Date.now() + 40 * 86400000).toISOString(), fabricSupply: 'designer', hasTechPack: false, runMode: 'self',
    });
    await sendBrief(bid, ['m_imran'], { m_imran: { reason: 'network_vouch', detail: 'x' } });

    await demoSignIn('u_imran');
    const req = await last();
    expect(req.text).toMatch(/New request from Naina/);
    expect(req.template).toBe('new_request');
    await tap(`r:${bid}`);
    expect((await last()).text).toMatch(/Why this reached you/);
    await tap(`q:${bid}`);
    await say('190');
    await tap('f:0');
    await tap('f:0');
    await tap('f:5');
    await say('21');
    await say('Two-colour prints need a day of drying per colour.');
    expect((await last()).text).toMatch(/You receive, in full: ₹15,960/);
    await tap('f:send');
    const quote = getDb().quotes.find((q) => q.briefId === bid && q.makerId === 'm_imran')!;
    expect(quote).toMatchObject({ pricePerPiecePaise: rupees(190), totalPaise: rupees(15960), leadTimeDays: 21, note: 'Two-colour prints need a day of drying per colour.' });

    await demoSignIn('u_naina');
    const oid = await bookAndPay((await getBrief(bid)).makers[0].quote!.id, { advanceApproved: true, method: 'upi', upiId: 'naina@okbank' });

    await demoSignIn('u_imran');
    expect((await last()).text).toMatch(/booked your quote/);
    await tap(`oc:${oid}`);
    expect(order(oid).status).toBe('confirmed');
    expect(allOut().some((m) => m.template === 'payment_released')).toBe(true);

    await demoSignIn('u_naina');
    await markFabricSent(oid, 'Sent by courier');
    await demoSignIn('u_imran');
    expect((await last()).text).toMatch(/sent the fabric/);
    await tap(`of:${oid}`);
    await say('76');
    expect((await last()).text).toMatch(/Short by 4/);
    await tap('f:skip');
    expect(order(oid).status).toBe('fabric_received');
    await tap(`os:${oid}`);
    await tap(`osp:${oid}`);
    await say('', ['file://front', 'file://close']);
    await tap('f:post');
    expect(order(oid).status).toBe('sample_ready');

    await demoSignIn('u_naina');
    await approveSample(oid);
    await demoSignIn('u_imran');
    expect((await last()).text).toMatch(/approved the sample/);
    await tap(`orun:${oid}`);
    // A photo sent outside any question can be posted on the order.
    await say('40 of 80 printed', ['file://progress']);
    await tap(`f:${oid}`);
    expect(getDb().stageUpdates.some((u) => u.orderId === oid && u.note === '40 of 80 printed')).toBe(true);
    await tap(`oq:${oid}`);
    await tap(`opk:${oid}`);
    await tap('f:80');
    await tap('f:skip');
    await tap(`od:${oid}`);
    await tap('f:Delhivery');
    await say('dl12345');
    await say('79');
    expect((await last()).text).toMatch(/Count shows 79/);
    await tap('f:80');
    expect(order(oid)).toMatchObject({ status: 'dispatched', tracking: { carrier: 'Delhivery', number: 'DL12345' } });
  });

  it('answers a designer message and declines a request, never telling the designer', async () => {
    await demoSignIn('u_imran');
    await tap('chat:cv_aisha_imran');
    await say('Yes, I can source the chanderi.');
    expect(getDb().messages.some((m) => m.conversationId === 'cv_aisha_imran' && m.senderProfileId === 'm_imran' && m.body === 'Yes, I can source the chanderi.')).toBe(true);
    await tap('dec:b_aisha_1');
    await tap('f:0');
    expect(getDb().briefMakers.find((x) => x.briefId === 'b_aisha_1' && x.makerId === 'm_imran')!.status).toBe('declined');
  });

  it('refuses an old button for a step that is already done, and shows where the order is', async () => {
    await demoSignIn('u_imran');
    await tap('oc:o_tara_1');
    await waSend({ payload: 'oc:o_tara_1', title: 'Confirm order' });
    expect((await last()).text).toMatch(/TL-\d{4}-\d{4}/);
    expect((await waThread()).messages.slice(-2)[0].text).toMatch(/has moved on/);
  });
});

describe('WhatsApp Business API limits', () => {
  it('keeps every message the assistant sends within the Cloud API limits', async () => {
    await demoSignIn('u_imran');
    for (const id of ['m:req', 'm:ord', 'm:pay', 'm:page']) await waSend({ payload: id, title: id });
    await say('menu');
    const problems = allOut().flatMap((m) => limitProblems(m).map((p) => `${p} in: ${m.text.slice(0, 40)}`));
    expect(problems).toEqual([]);
    const body = toCloudApi({ text: 'Confirm?', buttons: [{ id: 'oc:1', title: 'Confirm order' }] }, '+919800000011');
    expect(body[0]).toMatchObject({ messaging_product: 'whatsapp', type: 'interactive', interactive: { type: 'button', action: { buttons: [{ type: 'reply', reply: { id: 'oc:1', title: 'Confirm order' } }] } } });
  });
});
