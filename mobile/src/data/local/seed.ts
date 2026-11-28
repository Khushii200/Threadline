/**
 * Demo seed — every row is flagged isDemo / isTest. Names follow the prototype storyline
 * (Naina, designer, Pune; Imran Prints, block printer, Sanganer; Jaipur is a placeholder city).
 * People, quotes and orders here are fictional and must never be presented as real users.
 * All money movement is sandbox: no real money exists anywhere in this data.
 */
import { releaseSchedule } from '@/domain/fees';
import { rupees } from '@/domain/money';
import { quoteTotals } from '@/domain/quotes';
import { defaultSettings } from '@/domain/settings';
import type * as T from '@/domain/types';
import type { DB } from './store';
import { fanOut } from '../whatsapp/outbound';

export function buildSeed(now: Date): DB {
  const at = (days: number, hours = 0) => new Date(now.getTime() + days * 86400000 + hours * 3600000).toISOString();
  const S = defaultSettings;

  // ── Accounts ──────────────────────────────────────────────────────────────
  const user = (id: string, phone: string, fullName: string, city: string, extra: Partial<T.UserAccount> = {}): T.UserAccount => ({
    id, phone, fullName, city, preferredLanguage: 'en', appRole: 'user', isDemo: true, createdAt: at(-60), onboardedAt: at(-55), ...extra,
  });
  const users: T.UserAccount[] = [
    user('u_naina', '+919800000001', 'Naina Kulkarni', 'Pune', { activeProfileId: 'd_naina', activeProfileKind: 'designer', createdAt: at(-30), onboardedAt: at(-30) }),
    user('u_meher', '+919800000002', 'Meher Sethi', 'Pune', { activeProfileId: 'd_meher', activeProfileKind: 'designer' }),
    user('u_kabir', '+919800000003', 'Kabir Rao', 'Jaipur', { activeProfileId: 'd_kabir', activeProfileKind: 'designer' }),
    user('u_tara', '+919800000004', 'Tara Menon', 'Pune', { activeProfileId: 'd_tara', activeProfileKind: 'designer' }),
    user('u_aisha', '+919800000005', 'Aisha Khan', 'Mumbai', { activeProfileId: 'd_aisha', activeProfileKind: 'designer' }),
    user('u_rohan', '+919800000006', 'Rohan Iyer', 'Bengaluru', { activeProfileId: 'd_rohan', activeProfileKind: 'designer' }),
    user('u_imran', '+919800000011', 'Imran Chhipa', 'Jaipur', { preferredLanguage: 'hi', activeProfileId: 'm_imran', activeProfileKind: 'maker' }),
    user('u_farida', '+919800000012', 'Farida Bano', 'Bagru', { preferredLanguage: 'hi', activeProfileId: 'm_chhipa', activeProfileKind: 'maker' }),
    user('u_neel', '+919800000013', 'Neelesh Chhipa', 'Bagru', { preferredLanguage: 'hi', activeProfileId: 'm_neel', activeProfileKind: 'maker' }),
    user('u_ops', '+919800000099', 'Threadline Ops (demo)', 'Jaipur', { appRole: 'admin' }),
    user('u_pm', '+919800000098', 'Priya Shah', 'Jaipur', { appRole: 'pm' }),
  ];

  const designer = (id: string, userId: string, displayName: string, studioName: string, city: string, extra: Partial<T.DesignerProfile> = {}): T.DesignerProfile => ({
    id, userId, displayName, studioName, city, makes: ['Womenswear'], interestCrafts: ['Block printing'], interestMaterials: ['Cotton mul'],
    ordersPlaced: 0, isDemo: true, createdAt: at(-55), ...extra,
  });
  const designerProfiles: T.DesignerProfile[] = [
    designer('d_naina', 'u_naina', 'Naina', 'Studio Naina', 'Pune', { intent: 'starting_label', interestCrafts: ['Block printing', 'Hand embroidery'], createdAt: at(-30) }),
    designer('d_meher', 'u_meher', 'Meher', 'Meher Sethi Studio', 'Pune', { intent: 'starting_label', ordersPlaced: 2 }),
    designer('d_kabir', 'u_kabir', 'Kabir', 'Kabir Rao (studio assistant)', 'Jaipur', { intent: 'working_in_fashion', makes: ['Menswear'], ordersPlaced: 1 }),
    designer('d_tara', 'u_tara', 'Tara', 'Tara Menon Label', 'Pune', { intent: 'starting_label', ordersPlaced: 1 }),
    designer('d_aisha', 'u_aisha', 'Aisha', 'NIFT Mumbai student', 'Mumbai', { intent: 'student', cohortCode: 'NIFTM26' }),
    designer('d_rohan', 'u_rohan', 'Rohan', 'Iyer & Co.', 'Bengaluru', { makes: ['Menswear'], interestCrafts: ['Dabu printing'] }),
  ];

  // ── Makers ────────────────────────────────────────────────────────────────
  const maker = (id: string, o: Partial<T.MakerProfile> & Pick<T.MakerProfile, 'businessName' | 'businessType' | 'crafts' | 'city'>): T.MakerProfile => ({
    id, slug: id.replace('m_', ''), services: [], moq: 50, leadTimeDays: 21, priceMinPaise: rupees(140), priceMaxPaise: rupees(220), priceUnit: 'pc',
    monthlyCapacityPcs: 400, capacityCommittedPcs: 0, fabricSourcing: 'on_spec', languages: ['Hindi'], verificationStatus: 'verified',
    ordersCompleted: 0, isDemo: true, createdAt: at(-90), ...o,
  });
  const makerProfiles: T.MakerProfile[] = [
    maker('m_imran', { userId: 'u_imran', businessName: 'Imran Prints', ownerName: 'Imran Chhipa', businessType: 'printer', crafts: ['Block printing'], services: ['Kurta', 'Yardage', 'Dupatta', 'Job work on your fabric'], city: 'Jaipur', area: 'Sanganer', geo: { lat: 26.8206, lng: 75.7942 },
      about: 'Third-generation chhipa unit printing on cotton, mul and chanderi with hand-carved teak blocks. Takes small batches for new labels and does job work on fabric you supply.',
      moq: 50, leadTimeDays: 21, priceMinPaise: rupees(140), priceMaxPaise: rupees(220), monthlyCapacityPcs: 520, capacityCommittedPcs: 120, fabricSourcing: 'full', languages: ['Hindi', 'English'],
      verifiedAt: at(-70), responseTimeHrs: 6, ordersCompleted: 9, ratingAvg: 4.8, coverTone: '#2B3F7A' }),
    maker('m_chhipa', { userId: 'u_farida', businessName: 'Chhipa Block Studio', ownerName: 'Farida Bano', businessType: 'printer', crafts: ['Block printing', 'Natural dyeing'], services: ['Kurta', 'Yardage'], city: 'Bagru', geo: { lat: 26.8098, lng: 75.5416 },
      about: 'Women-run block printing studio in Bagru. Syahi-begar and indigo on cotton.', moq: 60, leadTimeDays: 18, priceMinPaise: rupees(150), priceMaxPaise: rupees(230), monthlyCapacityPcs: 300, capacityCommittedPcs: 80,
      verifiedAt: at(-60), responseTimeHrs: 10, ordersCompleted: 6, ratingAvg: 4.6, coverTone: '#7A3B2E' }),
    maker('m_bagru', { businessName: 'Bagru Rang Works', businessType: 'dyer', crafts: ['Block printing', 'Natural dyeing', 'Dabu printing'], services: ['Kurta', 'Yardage', 'Saree'], city: 'Bagru', geo: { lat: 26.8121, lng: 75.5468 },
      about: 'Natural dyes only: indigo, pomegranate, madder. Slow and careful.', moq: 40, leadTimeDays: 24, priceMinPaise: rupees(160), priceMaxPaise: rupees(240), monthlyCapacityPcs: 250,
      verifiedAt: at(-50), responseTimeHrs: 20, ordersCompleted: 4, ratingAvg: 4.5, coverTone: '#8C5A2B' }),
    maker('m_sanganer', { businessName: 'Sanganer Chhapai Ghar', businessType: 'printer', crafts: ['Block printing', 'Screen printing'], services: ['Kurta', 'Dupatta', 'Yardage'], city: 'Jaipur', area: 'Sanganer', geo: { lat: 26.8152, lng: 75.7889 },
      moq: 80, leadTimeDays: 15, priceMinPaise: rupees(120), priceMaxPaise: rupees(190), monthlyCapacityPcs: 800, verifiedAt: at(-40), responseTimeHrs: 12, ordersCompleted: 3, ratingAvg: 4.3, coverTone: '#B5651D' }),
    maker('m_neel', { userId: 'u_neel', businessName: 'Neel Dabu Unit', businessType: 'printer', crafts: ['Dabu printing', 'Block printing', 'Natural dyeing'], services: ['Yardage', 'Kurta'], city: 'Bagru', geo: { lat: 26.806, lng: 75.55 },
      moq: 50, leadTimeDays: 26, priceMinPaise: rupees(170), priceMaxPaise: rupees(260), monthlyCapacityPcs: 200, verificationStatus: 'pending', ordersCompleted: 0, coverTone: '#1F3A5F', createdAt: at(-20) }),
    maker('m_kutch', { businessName: 'Kutch Bandhani Co.', businessType: 'dyer', crafts: ['Bandhani'], services: ['Dupatta', 'Saree', 'Yardage'], city: 'Bhuj', geo: { lat: 23.2419, lng: 69.6669 },
      moq: 30, leadTimeDays: 18, priceMinPaise: rupees(260), priceMaxPaise: rupees(480), monthlyCapacityPcs: 150, verifiedAt: at(-80), ordersCompleted: 5, ratingAvg: 4.7, coverTone: '#A3262A' }),
    maker('m_ajrakh', { businessName: 'Ajrakhpur Naturals', businessType: 'printer', crafts: ['Ajrakh', 'Natural dyeing'], services: ['Yardage', 'Dupatta'], city: 'Ajrakhpur', geo: { lat: 23.193, lng: 69.73 },
      moq: 40, leadTimeDays: 30, priceMinPaise: rupees(320), priceMaxPaise: rupees(520), priceUnit: 'm', monthlyCapacityPcs: 180, verificationStatus: 'new', coverTone: '#5B1E2D', createdAt: at(-10) }),
    maker('m_surat', { businessName: 'Surat Digital Prints and Textiles', businessType: 'printer', crafts: ['Digital printing'], services: ['Yardage', 'T-shirt', 'Dress'], city: 'Surat', geo: { lat: 21.1702, lng: 72.8311 },
      moq: 150, leadTimeDays: 9, priceMinPaise: rupees(60), priceMaxPaise: rupees(110), monthlyCapacityPcs: 5000, fabricSourcing: 'full', languages: ['Gujarati', 'Hindi', 'English'], verifiedAt: at(-100), ordersCompleted: 12, ratingAvg: 4.2, coverTone: '#2E6F8E' }),
    maker('m_pinkcity', { businessName: 'Pink City Stitching Unit', businessType: 'tailor', crafts: ['Stitching', 'Pattern making', 'Finishing'], services: ['Kurta', 'Kurta set', 'Co-ord set', 'Dress', 'Shirt'], city: 'Jaipur', geo: { lat: 26.9124, lng: 75.7873 },
      moq: 50, leadTimeDays: 14, priceMinPaise: rupees(180), priceMaxPaise: rupees(320), monthlyCapacityPcs: 900, fabricSourcing: 'none', verifiedAt: at(-65), ordersCompleted: 7, ratingAvg: 4.4, coverTone: '#C27C8E' }),
    maker('m_shabana', { businessName: 'Shabana Tailors', ownerName: 'Shabana', businessType: 'tailor', crafts: ['Stitching', 'Finishing'], services: ['Kurta', 'Dress'], city: 'Pune', geo: { lat: 18.5204, lng: 73.8567 },
      moq: 20, leadTimeDays: 10, priceMinPaise: rupees(220), priceMaxPaise: rupees(350), monthlyCapacityPcs: 120, fabricSourcing: 'none', verificationStatus: 'unclaimed', createdByDesignerId: 'd_meher', coverTone: '#6B4E71', createdAt: at(-25) }),
    maker('m_lucknow', { businessName: 'Lucknow Chikan Ghar', businessType: 'embroiderer', crafts: ['Chikankari', 'Hand embroidery'], services: ['Kurta', 'Dupatta'], city: 'Lucknow', geo: { lat: 26.8467, lng: 80.9462 },
      moq: 25, leadTimeDays: 35, priceMinPaise: rupees(650), priceMaxPaise: rupees(1800), monthlyCapacityPcs: 120, verifiedAt: at(-75), ordersCompleted: 4, ratingAvg: 4.9, coverTone: '#E8E1D3' }),
    maker('m_maheshwar', { businessName: 'Maheshwar Handloom Collective', businessType: 'weaver', crafts: ['Handloom weaving', 'Fabric supply'], services: ['Yardage', 'Saree', 'Dupatta'], city: 'Maheshwar', geo: { lat: 22.1755, lng: 75.5871 },
      moq: 100, leadTimeDays: 28, priceMinPaise: rupees(240), priceMaxPaise: rupees(420), priceUnit: 'm', monthlyCapacityPcs: 600, fabricSourcing: 'full', verifiedAt: at(-120), ordersCompleted: 8, ratingAvg: 4.6, coverTone: '#2F6B5A' }),
    maker('m_shantipur', { businessName: 'Shantipur Jamdani Weavers', businessType: 'weaver', crafts: ['Jamdani', 'Handloom weaving'], services: ['Saree', 'Yardage'], city: 'Shantipur', geo: { lat: 23.2546, lng: 88.4363 },
      moq: 20, leadTimeDays: 40, priceMinPaise: rupees(900), priceMaxPaise: rupees(2600), monthlyCapacityPcs: 60, verificationStatus: 'new', coverTone: '#D9C6A5', createdAt: at(-5) }),
    maker('m_tirupur', { businessName: 'Tirupur Knit Works', businessType: 'unit', crafts: ['Knitwear', 'Stitching', 'Screen printing'], services: ['T-shirt'], city: 'Tirupur', geo: { lat: 11.1085, lng: 77.3411 },
      moq: 200, leadTimeDays: 20, priceMinPaise: rupees(140), priceMaxPaise: rupees(260), monthlyCapacityPcs: 10000, fabricSourcing: 'full', languages: ['Tamil', 'English'], verifiedAt: at(-150), ordersCompleted: 15, ratingAvg: 4.1, coverTone: '#3B5B7A' }),
    // Naina also runs a small embroidery unit: used to prove "you cannot vouch for or quote on your own page".
    maker('m_naina_emb', { userId: 'u_naina', businessName: 'Naina Hand Embroidery', businessType: 'embroiderer', crafts: ['Hand embroidery'], services: ['Kurta', 'Dupatta'], city: 'Pune',
      moq: 10, leadTimeDays: 20, priceMinPaise: rupees(400), priceMaxPaise: rupees(900), monthlyCapacityPcs: 40, fabricSourcing: 'none', verificationStatus: 'new', coverTone: '#9A6B4F', createdAt: at(-30) }),
  ];

  const makerContacts: T.MakerContact[] = makerProfiles.map((m, i) => ({ makerId: m.id, phone: `+91940000${String(100 + i).padStart(4, '0')}`, whatsapp: `+91940000${String(100 + i).padStart(4, '0')}` }));

  const verificationChecks: T.VerificationCheck[] = makerProfiles.flatMap((m) => {
    if (m.verificationStatus === 'verified')
      return (['id', 'business', 'unit_visit', 'first_orders'] as const).map((k, i) => ({ id: `vc_${m.id}_${k}`, makerId: m.id, kind: k, passed: true, by: 'u_ops', at: at(-80 + i) }));
    if (m.verificationStatus === 'pending')
      return [{ id: `vc_${m.id}_id`, makerId: m.id, kind: 'id' as const, passed: true, by: 'u_ops', at: at(-3) }];
    return [];
  });
  const verificationDocuments: T.VerificationDocument[] = [
    { id: 'vd_neel_id', makerId: 'm_neel', docType: 'id', storagePath: 'verification-docs/m_neel/aadhaar-masked.pdf', fileName: 'ID (masked).pdf', status: 'accepted', reviewedBy: 'u_ops', createdAt: at(-6) },
    { id: 'vd_neel_biz', makerId: 'm_neel', docType: 'business_proof', storagePath: 'verification-docs/m_neel/udyam.pdf', fileName: 'Udyam certificate.pdf', status: 'submitted', createdAt: at(-6) },
  ];
  const payoutAccounts: T.PayoutAccount[] = [
    { id: 'pa_imran', makerId: 'm_imran', method: 'upi', upiId: 'imranprints@okbank', nameOnAccount: 'Imran Chhipa', nameMatch: true, verified: true, createdAt: at(-70) },
    { id: 'pa_chhipa', makerId: 'm_chhipa', method: 'bank', accountLast4: '4471', ifsc: 'SBIN0001234', nameOnAccount: 'Farida Bano', nameMatch: true, verified: true, createdAt: at(-60) },
    { id: 'pa_neel', makerId: 'm_neel', method: 'upi', upiId: 'neeldabu@oksbi', nameOnAccount: 'Neelesh Chhipa', nameMatch: true, verified: false, createdAt: at(-6) },
  ];

  const portfolio: T.PortfolioItem[] = [
    ['m_imran', 'Indigo dabu on mul', '#2B3F7A'], ['m_imran', 'Buti kurta yardage', '#B0413E'], ['m_imran', 'Border print dupatta', '#D9A441'], ['m_imran', 'Carving a block (video)', '#6B4A2B'],
    ['m_chhipa', 'Syahi-begar on cotton', '#3D2B1F'], ['m_chhipa', 'Indigo kurta set', '#24395E'], ['m_bagru', 'Pomegranate yellow yardage', '#C9A13B'], ['m_bagru', 'Madder red buti', '#8E2F25'],
    ['m_kutch', 'Leheriya dupatta', '#C0392B'], ['m_lucknow', 'Shadow work kurta', '#EDE6D6'], ['m_maheshwar', 'Maheshwari check', '#2F6B5A'], ['m_surat', 'Floral digital print', '#2E6F8E'],
  ].map(([makerId, caption, tone], i) => ({ id: `pf_${i}`, makerId, caption, tone, kind: caption.includes('video') ? 'video' : 'photo', madeWithTags: [], createdAt: at(-40 + i) }));

  // ── Circles ───────────────────────────────────────────────────────────────
  const circles: T.Circle[] = [
    { id: 'c_pune', name: 'Pune Makers', kind: 'city', city: 'Pune', joinCode: 'PUNE26', description: 'Designers and small labels in Pune sharing who they trust.', isDemo: true, createdAt: at(-200) },
    { id: 'c_flame', name: 'FLAME Design Alumni', kind: 'alumni', joinCode: 'FLAME24', description: 'Alumni of the FLAME design programme.', isDemo: true, createdAt: at(-300) },
    { id: 'c_nift', name: 'NIFT Mumbai 2026', kind: 'cohort', city: 'Mumbai', joinCode: 'NIFTM26', description: 'Your batch. Their vouches rank makers for you.', isDemo: true, createdAt: at(-150) },
    { id: 'c_block', name: 'Block print people', kind: 'craft', joinCode: 'BLOCK1', description: 'Everything hand block: printers, dyers, carvers.', isDemo: true, createdAt: at(-120) },
    { id: 'c_blr', name: 'Bengaluru Menswear', kind: 'city', city: 'Bengaluru', joinCode: 'BLRMEN', description: 'Shirting, tailoring and knit people in Bengaluru.', isDemo: true, createdAt: at(-90) },
  ];
  let cm = 0;
  const member = (circleId: string, profileId: string, profileKind: T.ProfileKind = 'designer'): T.CircleMember => ({ id: `cm_${cm++}`, circleId, profileId, profileKind, role: 'member', joinedAt: at(-50) });
  const circleMembers: T.CircleMember[] = [
    member('c_pune', 'd_naina'), member('c_flame', 'd_naina'),
    member('c_pune', 'd_meher'), member('c_nift', 'd_meher'),
    member('c_pune', 'd_tara'),
    member('c_flame', 'd_kabir'), member('c_block', 'd_kabir'),
    member('c_nift', 'd_aisha'),
    member('c_block', 'd_rohan'), member('c_blr', 'd_rohan'),
    member('c_block', 'm_imran', 'maker'), member('c_block', 'm_chhipa', 'maker'),
  ];

  // ── Vouches (real-looking, every one tied to a named designer) ────────────
  const vouch = (id: string, by: string, makerId: string, kind: T.VouchKind, line: string, strengths: string[], days: number, orderId?: string): T.Vouch => ({ id, voucherDesignerId: by, makerId, kind, orderId, line, strengths, status: 'active', createdAt: at(days) });
  const vouches: T.Vouch[] = [
    vouch('v_meher_imran', 'd_meher', 'm_imran', 'order_backed', 'Matched my swatch on the second strike and told me early when the indigo ran late.', ['Colour matching', 'Honest about timelines'], -20, 'o_meher_1'),
    vouch('v_kabir_imran', 'd_kabir', 'm_imran', 'external', 'Good for small batches. He will say no if the timeline is not real.', ['Small batches', 'Honest about timelines'], -35),
    vouch('v_tara_chhipa', 'd_tara', 'm_chhipa', 'order_backed', 'Indigo came out exactly as the strike-off. Farida sends photos without being asked.', ['Colour matching', 'Good communication'], -15, 'o_tara_old'),
    vouch('v_kabir_bagru', 'd_kabir', 'm_bagru', 'external', 'Natural dyes done properly. Slow, so plan a week extra.', ['Colour matching'], -28),
    vouch('v_meher_shabana', 'd_meher', 'm_shabana', 'external', 'Finishing is neat and she will alter samples the same day.', ['Fine finishing', 'Small batches'], -25),
    vouch('v_aisha_kutch', 'd_aisha', 'm_kutch', 'external', 'Our whole batch used them for final jury. Tight ties, no bleeding.', ['Fine finishing'], -40),
    vouch('v_rohan_neel', 'd_rohan', 'm_neel', 'external', 'New on Threadline but I have used Neel for two seasons. Lovely dabu.', ['Colour matching', 'Fair pricing'], -12),
    vouch('v_aisha_lucknow', 'd_aisha', 'm_lucknow', 'external', 'Patient with first-timers. Shadow work is very fine.', ['Fine finishing'], -45),
  ];

  // ── Materials ─────────────────────────────────────────────────────────────
  const material = (id: string, name: string, kind: string, fibre: string, originCity: string, min: number, max: number, tone: string, extra: Partial<T.Material> = {}): T.Material => ({
    id, name, kind, fibre, originCity, priceMinPaise: rupees(min), priceMaxPaise: rupees(max), priceUnit: 'm', tone, isDemo: true, ...extra,
  });
  const materials: T.Material[] = [
    material('mat_mul', 'Cotton mul, 60s', 'Cotton mul', 'Cotton', 'Jaipur', 85, 120, '#F3EBDD', { gsm: 70, weave: 'Plain', description: 'Soft, airy and takes block print evenly. Pre-wash before printing.' }),
    material('mat_cambric', 'Cotton cambric', 'Cotton cambric', 'Cotton', 'Ahmedabad', 95, 140, '#EFE7DA', { gsm: 110, weave: 'Plain' }),
    material('mat_chanderi', 'Chanderi silk-cotton', 'Chanderi', 'Silk-cotton', 'Chanderi', 260, 420, '#E9DCC0', { gsm: 60, weave: 'Plain, sheer' }),
    material('mat_handloom', 'Handloom cotton, 2/60', 'Handloom cotton', 'Cotton', 'Maheshwar', 180, 260, '#E3D5BC', { weave: 'Handloom plain', supplierMakerId: 'm_maheshwar' }),
    material('mat_maheshwari', 'Maheshwari check', 'Handloom cotton', 'Silk-cotton', 'Maheshwar', 300, 440, '#2F6B5A', { supplierMakerId: 'm_maheshwar' }),
    material('mat_linen', 'Linen, 60 lea', 'Linen', 'Linen', 'Kolkata', 320, 480, '#D8CDB8', { gsm: 150 }),
    material('mat_khadi', 'Khadi cotton', 'Khadi', 'Cotton', 'Ponduru', 160, 240, '#E6DAC4', { weave: 'Hand-spun, handwoven' }),
    material('mat_modal', 'Modal satin', 'Modal', 'Modal', 'Surat', 210, 300, '#CFC6D9', { supplierMakerId: 'm_surat' }),
    material('mat_jersey', 'Organic cotton jersey', 'Organic cotton jersey', 'Cotton', 'Tirupur', 380, 520, '#D6D9DE', { priceUnit: 'kg', gsm: 180, supplierMakerId: 'm_tirupur' }),
    material('mat_ajrakh', 'Ajrakh-printed cotton', 'Handloom cotton', 'Cotton', 'Ajrakhpur', 380, 560, '#5B1E2D', { supplierMakerId: 'm_ajrakh' }),
  ];

  // ── Posts (Work feed) ─────────────────────────────────────────────────────
  const posts: T.Post[] = [
    ['m_imran', 'product', 'Two-colour buti kurta', '#B0413E', 186, 50, ['Block printing', 'Cotton mul']],
    ['m_imran', 'process_video', 'Carving a new teak block', '#6B4A2B', undefined, undefined, ['Block printing']],
    ['m_chhipa', 'swatch', 'Syahi-begar strike-offs', '#3D2B1F', 160, 60, ['Block printing', 'Natural dyeing']],
    ['m_bagru', 'product', 'Pomegranate-dyed yardage', '#C9A13B', 210, 40, ['Natural dyeing']],
    ['m_kutch', 'product', 'Leheriya dupatta', '#C0392B', 340, 30, ['Bandhani']],
    ['m_lucknow', 'product', 'Shadow-work kurta panel', '#EDE6D6', 980, 25, ['Chikankari']],
    ['m_maheshwar', 'swatch', 'New Maheshwari checks', '#2F6B5A', 360, 100, ['Handloom weaving']],
    ['m_surat', 'product', 'Floral print on modal', '#2E6F8E', 92, 150, ['Digital printing', 'Modal']],
    ['m_neel', 'process_video', 'Dabu mud resist, step by step', '#1F3A5F', undefined, undefined, ['Dabu printing']],
    ['m_pinkcity', 'product', 'Co-ord set, sampled for a label', '#C27C8E', 260, 50, ['Stitching']],
    ['m_tirupur', 'product', 'Heavyweight organic tee', '#3B5B7A', 210, 200, ['Knitwear']],
    ['m_sanganer', 'swatch', 'Screen + block combo strike-offs', '#B5651D', 140, 80, ['Block printing', 'Screen printing']],
  ].map(([makerId, kind, title, tone, price, moq, tags], i) => ({
    id: `post_${i}`, makerId: makerId as string, kind: kind as T.PostKind, title: title as string, tone: tone as string,
    fromPricePaise: price ? rupees(price as number) : undefined, moq: moq as number | undefined, madeWithTags: tags as string[], isSponsored: false, createdAt: at(-i * 2 - 1),
  }));

  const follows: T.Follow[] = [
    { id: 'f1', followerProfileId: 'd_naina', targetType: 'maker', targetId: 'm_imran', createdAt: at(-20) },
    { id: 'f2', followerProfileId: 'd_naina', targetType: 'maker', targetId: 'm_bagru', createdAt: at(-18) },
    { id: 'f3', followerProfileId: 'd_meher', targetType: 'maker', targetId: 'm_imran', createdAt: at(-60) },
    { id: 'f4', followerProfileId: 'd_naina', targetType: 'material', targetId: 'mat_mul', createdAt: at(-15) },
  ];

  const circlePosts: T.CirclePost[] = [
    { id: 'cp1', circleId: 'c_pune', authorProfileId: 'd_tara', authorKind: 'designer', kind: 'ask', body: 'Who does small-run pleating near Pune? About 40 skirts.', createdAt: at(-1, -3) },
    { id: 'cp2', circleId: 'c_pune', authorProfileId: 'd_meher', authorKind: 'designer', kind: 'vouch', body: 'Vouched for Imran Prints after our kurta run. Order-backed now.', makerId: 'm_imran', createdAt: at(-2) },
    { id: 'cp3', circleId: 'c_flame', authorProfileId: 'd_kabir', authorKind: 'designer', kind: 'new_maker', body: 'Added a natural dyer in Bagru. Worked together outside Threadline.', makerId: 'm_bagru', createdAt: at(-3) },
    { id: 'cp4', circleId: 'c_pune', authorProfileId: 'd_meher', authorKind: 'designer', kind: 'answer', parentId: 'cp1', body: 'Shabana Tailors in Kothrud does pleats. Not on Threadline yet, I invited her.', makerId: 'm_shabana', createdAt: at(-1) },
  ];

  // ── Briefs, quotes, orders ────────────────────────────────────────────────
  const brief = (id: string, designerId: string, o: Partial<T.Brief>): T.Brief => ({
    id, designerId, title: 'Block-printed kurtas', category: 'Block printing', productType: 'Kurta', quantity: 100, sizes: {},
    spec: { fabric: 'Cotton mul, 60s', print: 'All-over buti', colours: 2 }, fabricSupply: 'designer', hasTechPack: false, runMode: 'self', status: 'draft',
    deliverCity: 'Pune', productionCity: 'Jaipur', isDemo: true, createdAt: at(-5), updatedAt: at(-5), ...o,
  });
  const briefs: T.Brief[] = [
    brief('b_naina_draft', 'd_naina', { sizes: { S: 20, M: 40, L: 30, XL: 10 }, targetPricePaise: rupees(200), deadline: at(29), createdAt: at(-1), updatedAt: at(-1) }),
    brief('b_meher_1', 'd_meher', { quantity: 120, targetPricePaise: rupees(210), deadline: at(-25), status: 'booked', sentAt: at(-62), createdAt: at(-63) }),
    brief('b_meher_2', 'd_meher', { title: 'Indigo co-ord sets', productType: 'Co-ord set', quantity: 80, spec: { fabric: 'Cotton cambric', print: 'Indigo dabu, border', colours: 1 }, targetPricePaise: rupees(240), deadline: at(24), status: 'booked', sentAt: at(-12), createdAt: at(-13) }),
    brief('b_tara_old', 'd_tara', { title: 'Indigo kurtas', quantity: 60, targetPricePaise: rupees(230), deadline: at(-40), status: 'booked', sentAt: at(-80), createdAt: at(-81) }),
    brief('b_tara_1', 'd_tara', { title: 'Block-printed dresses', productType: 'Dress', quantity: 70, spec: { fabric: 'Cotton mul', print: 'Floral jaal', colours: 2 }, targetPricePaise: rupees(260), deadline: at(30), status: 'booked', sentAt: at(-3), createdAt: at(-4) }),
    brief('b_kabir_1', 'd_kabir', { title: 'Block-printed shirts', productType: 'Shirt', quantity: 60, spec: { fabric: 'Handloom cotton', print: 'Small buti', colours: 1 }, targetPricePaise: rupees(190), deadline: at(5), status: 'booked', sentAt: at(-35), createdAt: at(-36) }),
    brief('b_aisha_1', 'd_aisha', { title: 'Block-printed dupattas for jury', productType: 'Dupatta', quantity: 60, spec: { fabric: 'Chanderi', print: 'Border and pallu', colours: 2 }, targetPricePaise: rupees(280), deadline: at(26), fabricSupply: 'maker_on_spec', status: 'sent', sentAt: at(0, -5), createdAt: at(0, -6), deliverCity: 'Mumbai' }),
  ];

  const bm = (briefId: string, makerId: string, rank: number, reason: T.MatchReason, reasonDetail: string, status: T.BriefMakerStatus, sentAt?: string): T.BriefMaker => ({ id: `bm_${briefId}_${makerId}`, briefId, makerId, rank, reason, reasonDetail, status, sentAt, createdAt: sentAt ?? at(-1) });
  const briefMakers: T.BriefMaker[] = [
    bm('b_meher_1', 'm_imran', 1, 'network_vouch', 'Vouched by 1 person you know', 'quoted', at(-62)),
    bm('b_meher_1', 'm_chhipa', 2, 'friend_of_circle', "Vouched in friends' circles", 'quoted', at(-62)),
    bm('b_meher_1', 'm_bagru', 3, 'verified', 'Verified only', 'quoted', at(-62)),
    bm('b_meher_2', 'm_imran', 1, 'direct_reorder', 'Reorder from My Book', 'quoted', at(-12)),
    bm('b_tara_old', 'm_chhipa', 1, 'verified', 'Verified only', 'quoted', at(-80)),
    bm('b_tara_1', 'm_imran', 1, 'network_vouch', 'Vouched by 2 people you know', 'quoted', at(-3)),
    bm('b_tara_1', 'm_sanganer', 2, 'verified', 'Verified only', 'declined', at(-3)),
    bm('b_kabir_1', 'm_chhipa', 1, 'verified', 'Verified only', 'quoted', at(-35)),
    bm('b_aisha_1', 'm_imran', 1, 'friend_of_circle', "Vouched in friends' circles", 'sent', at(0, -5)),
    bm('b_aisha_1', 'm_chhipa', 2, 'verified', 'Verified only', 'opened', at(0, -5)),
    bm('b_aisha_1', 'm_sanganer', 3, 'verified', 'Verified only', 'sent', at(0, -5)),
  ];

  const quote = (id: string, briefId: string, makerId: string, qty: number, perPc: number, o: Partial<T.Quote> = {}): T.Quote => {
    const base = { pricePerPiecePaise: rupees(perPc), fabricCostPaise: 0, sampleCostPaise: 0, deliveryCostPaise: rupees(600), otherCharges: [], gstRatePct: 5, ...o };
    const t = quoteTotals(base, qty);
    return {
      id, briefId, makerId, version: 1, status: 'submitted', quantity: qty, inclusions: ['Pre-production sample', 'Printing / production', 'Quality check', 'Packing', 'Delivery to designer'],
      exclusions: ['Fabric', 'Stitching'], moq: 50, leadTimeDays: 21, validUntil: at(7), createdAt: at(-1), ...base, ...o,
      totalPaise: t.totalPaise, landedPerPiecePaise: t.landedPerPiecePaise, isComplete: true,
    };
  };
  const quotes: T.Quote[] = [
    quote('q_meher1_imran', 'b_meher_1', 'm_imran', 120, 178, { status: 'accepted', validUntil: at(-55), createdAt: at(-61) }),
    quote('q_meher1_chhipa', 'b_meher_1', 'm_chhipa', 120, 186, { status: 'not_chosen', leadTimeDays: 18, validUntil: at(-55), createdAt: at(-61) }),
    quote('q_meher1_bagru', 'b_meher_1', 'm_bagru', 120, 198, { status: 'not_chosen', leadTimeDays: 24, validUntil: at(-55), createdAt: at(-61) }),
    quote('q_meher2_imran', 'b_meher_2', 'm_imran', 80, 205, { status: 'accepted', validUntil: at(-5), createdAt: at(-11) }),
    quote('q_taraold_chhipa', 'b_tara_old', 'm_chhipa', 60, 190, { status: 'accepted', validUntil: at(-73), createdAt: at(-79) }),
    quote('q_tara1_imran', 'b_tara_1', 'm_imran', 70, 215, { status: 'accepted', validUntil: at(4), createdAt: at(-2) }),
    quote('q_kabir1_chhipa', 'b_kabir_1', 'm_chhipa', 60, 170, { status: 'accepted', leadTimeDays: 18, validUntil: at(-28), createdAt: at(-34) }),
  ];

  // Orders and their ledgers — amounts are derived with the same domain functions the app uses.
  const orders: T.Order[] = [];
  const transactions: T.Transaction[] = [];
  const payments: T.Payment[] = [];
  const payouts: T.Payout[] = [];
  const stageUpdates: T.StageUpdate[] = [];
  const sampleReviews: T.SampleReview[] = [];
  const inspections: T.Inspection[] = [];
  const reviews: T.Review[] = [];
  let txn = 0;
  const tx = (orderId: string, type: T.TxnType, amountPaise: number, reason: string, createdAt: string, actorId = 'system'): T.Transaction => {
    const t: T.Transaction = { id: `tx_${txn++}`, orderId, type, amountPaise, reason, actorId, isTest: true, createdAt };
    transactions.push(t);
    return t;
  };
  const payout = (makerId: string, orderId: string, t: T.Transaction, paid: boolean) =>
    payouts.push({ id: `po_${t.id}`, makerId, orderId, transactionId: t.id, amountPaise: t.amountPaise, payoutAccountId: `pa_${makerId.replace('m_', '')}`, status: paid ? 'paid' : 'scheduled', slaDueAt: new Date(new Date(t.createdAt).getTime() + S.payoutSlaHours * 3600000).toISOString(), paidAt: paid ? t.createdAt : undefined, isTest: true, createdAt: t.createdAt });

  const mkOrder = (id: string, code: string, briefId: string, q: T.Quote, designerId: string, status: T.Order['status'], kind: T.OrderKind, created: number, extra: Partial<T.Order> = {}): T.Order => {
    const o: T.Order = {
      id, code, briefId, quoteId: q.id, designerId, makerId: q.makerId, kind, status, quantity: q.quantity, agreedTotalPaise: q.totalPaise,
      platformFeePaise: 0, feeRule: 'first_order_waived', paymentPlan: 'staged', split: S.stagedSplit, advanceApproved: true, delaysPosted: 0,
      sampleRevisions: 0, fabricBy: 'designer', shipping: 'maker', dueDate: at(created + q.leadTimeDays + 2), isTest: true, createdAt: at(created), updatedAt: at(created), ...extra,
    };
    orders.push(o);
    payments.push({ id: `pay_${id}`, orderId: id, payerDesignerId: designerId, gateway: 'sandbox', gatewayRef: `sbx_${id}`, amountPaise: o.agreedTotalPaise + o.platformFeePaise, feePaise: o.platformFeePaise, gstOnFeePaise: Math.round(o.platformFeePaise * 0.18), method: 'upi', status: 'captured', isTest: true, createdAt: at(created) });
    tx(id, 'hold', o.agreedTotalPaise, 'Paid into protected payment (sandbox)', at(created), designerId);
    if (o.platformFeePaise) tx(id, 'fee', o.platformFeePaise, 'Threadline platform fee, paid by designer', at(created), designerId);
    return o;
  };
  const upd = (orderId: string, stage: T.Order['status'], kind: T.StageUpdateKind, note: string, days: number, authorProfileId: string, authorKind: T.StageUpdate['authorKind'] = 'maker', extra: Partial<T.StageUpdate> = {}) =>
    stageUpdates.push({ id: `su_${stageUpdates.length}`, orderId, stage, kind, note, photos: [], authorProfileId, authorKind, createdAt: at(days), ...extra });

  // 1) Meher × Imran — closed, reviewed, order-backed vouch. Powers My Book + Reorder.
  const q1 = quotes[0];
  const o1 = mkOrder('o_meher_1', 'TL-2026-0098', 'b_meher_1', q1, 'd_meher', 'closed', 'standard', -60, { acceptedQuantity: 116, deliveredAt: at(-27), closedAt: at(-24), revisedDueDate: at(-27), delaysPosted: 1 });
  const r1 = releaseSchedule(o1.agreedTotalPaise, 'staged', o1.split, true);
  payout('m_imran', o1.id, tx(o1.id, 'release_advance', r1.advance, 'Maker confirmed: material advance', at(-59)), true);
  payout('m_imran', o1.id, tx(o1.id, 'release_sample', r1.sample, 'Sample approved', at(-50)), true);
  const perPc1 = Math.round(o1.agreedTotalPaise / o1.quantity);
  tx(o1.id, 'freeze', perPc1 * 4, '4 pieces reported: colour bleed', at(-27));
  payout('m_imran', o1.id, tx(o1.id, 'release_prorata', r1.delivery - perPc1 * 4, '116 of 120 accepted', at(-27)), true);
  tx(o1.id, 'refund', perPc1 * 4, 'Partial refund for 4 pieces (maker agreed)', at(-25), 'u_ops');
  inspections.push({ id: 'in_o1', orderId: o1.id, acceptedQty: 116, faultyQty: 4, checklist: { count: true, placement: true, colour: false, defects: false }, decision: 'accept_part', createdAt: at(-27) });
  reviews.push({ id: 'rv_o1', orderId: o1.id, designerId: 'd_meher', makerId: 'm_imran', rating: 5, text: 'Matched my swatch on the second strike. Four pieces bled; refunded without fuss.', createdAt: at(-24) });
  upd(o1.id, 'confirmed', 'confirm', 'Confirmed. Fabric expected Monday.', -59, 'm_imran');
  upd(o1.id, 'sample_ready', 'sample', 'Sample on mul. Second colour a little deeper than your swatch.', -52, 'm_imran');
  upd(o1.id, 'in_production', 'delay', 'Indigo vat needed two more days to rest.', -35, 'm_imran', 'maker', { newDueDate: at(-27), delayReason: 'Indigo vat resting' });
  upd(o1.id, 'dispatched', 'dispatch', 'Packed 120 pieces. Tracking added.', -29, 'm_imran', 'maker', { tracking: { carrier: 'Delhivery', number: 'DLV2026098' }, count: 120 });

  // 2) Meher × Imran — repeat order, sample ready: Meher must act (approve or ask for changes).
  const q2 = quotes[3];
  const o2 = mkOrder('o_meher_2', 'TL-2026-0131', 'b_meher_2', q2, 'd_meher', 'sample_ready', 'repeat', -10, { feeRule: 'repeat', platformFeePaise: Math.round(q2.totalPaise * S.demoRepeatFeePct / 100) });
  if (o2.platformFeePaise) tx(o2.id, 'fee', o2.platformFeePaise, 'Threadline repeat-order fee (sandbox value), paid by designer', at(-10), 'd_meher');
  const r2 = releaseSchedule(o2.agreedTotalPaise, 'staged', o2.split, true);
  payout('m_imran', o2.id, tx(o2.id, 'release_advance', r2.advance, 'Maker confirmed: material advance', at(-9)), true);
  upd(o2.id, 'confirmed', 'confirm', 'Confirmed. Same blocks as last time.', -9, 'm_imran');
  upd(o2.id, 'fabric_received', 'fabric_count', '80 cut lengths counted. No stains or damage.', -7, 'm_imran', 'maker', { count: 80 });
  upd(o2.id, 'sample_ready', 'sample', 'Pre-production co-ord sample. Border placement matches your sketch.', 0, 'm_imran', 'maker', { photos: ['tone:#24395E', 'tone:#3B5C8C', 'tone:#E9DCC0'] });

  // 3) Tara × Imran — paid, waiting for Imran to confirm (maker must act).
  const q3 = quotes[5];
  mkOrder('o_tara_1', 'TL-2026-0142', 'b_tara_1', q3, 'd_tara', 'paid_protected', 'standard', 0, { feeRule: 'standard', platformFeePaise: Math.round(q3.totalPaise * S.demoPlatformFeePct / 100), confirmBy: at(0, 17) });
  tx('o_tara_1', 'fee', Math.round(q3.totalPaise * S.demoPlatformFeePct / 100), 'Threadline platform fee (sandbox value), paid by designer', at(0), 'd_tara');

  // 4) Kabir × Chhipa — delivered, inside the inspection window (Kabir must inspect).
  const q4 = quotes[6];
  const o4 = mkOrder('o_kabir_1', 'TL-2026-0117', 'b_kabir_1', q4, 'd_kabir', 'delivered', 'standard', -33, { deliveredAt: at(0, -2), inspectionDeadline: at(0, 46) });
  const r4 = releaseSchedule(o4.agreedTotalPaise, 'staged', o4.split, true);
  payout('m_chhipa', o4.id, tx(o4.id, 'release_advance', r4.advance, 'Maker confirmed: material advance', at(-32)), true);
  payout('m_chhipa', o4.id, tx(o4.id, 'release_sample', r4.sample, 'Sample approved', at(-22)), true);
  upd(o4.id, 'dispatched', 'dispatch', '60 shirts packed. Courier booked.', -3, 'm_chhipa', 'maker', { tracking: { carrier: 'BlueDart', number: 'BD55102' }, count: 60 });

  // 5) Tara × Chhipa — old closed order that backs Tara's vouch.
  const q5 = quotes[4];
  const o5 = mkOrder('o_tara_old', 'TL-2026-0061', 'b_tara_old', q5, 'd_tara', 'closed', 'standard', -78, { acceptedQuantity: 60, deliveredAt: at(-50), closedAt: at(-48) });
  const r5 = releaseSchedule(o5.agreedTotalPaise, 'staged', o5.split, true);
  payout('m_chhipa', o5.id, tx(o5.id, 'release_advance', r5.advance, 'Maker confirmed', at(-77)), true);
  payout('m_chhipa', o5.id, tx(o5.id, 'release_sample', r5.sample, 'Sample approved', at(-65)), true);
  payout('m_chhipa', o5.id, tx(o5.id, 'release_delivery', r5.delivery, 'Delivery accepted', at(-49)), true);
  reviews.push({ id: 'rv_o5', orderId: o5.id, designerId: 'd_tara', makerId: 'm_chhipa', rating: 5, text: 'Exactly like the strike-off.', createdAt: at(-48) });

  // ── Messages, My Book, notifications ──────────────────────────────────────
  const conversations: T.Conversation[] = [
    { id: 'cv_o2', designerId: 'd_meher', makerId: 'm_imran', orderId: 'o_meher_2', createdAt: at(-10), lastMessageAt: at(0, -1) },
    { id: 'cv_aisha_imran', designerId: 'd_aisha', makerId: 'm_imran', briefId: 'b_aisha_1', createdAt: at(0, -4), lastMessageAt: at(0, -4) },
  ];
  const messages: T.Message[] = [
    { id: 'msg1', conversationId: 'cv_o2', senderProfileId: 'm_imran', senderKind: 'maker', body: 'Sample photos are up. The border is 2 cm wider than last time as you asked.', attachments: [], createdAt: at(0, -1) },
    { id: 'msg2', conversationId: 'cv_aisha_imran', senderProfileId: 'd_aisha', senderKind: 'designer', body: 'Hi Imran, can you source the chanderi too, or should I send it?', attachments: [], createdAt: at(0, -4) },
  ];
  const savedItems: T.SavedItem[] = [
    { id: 'sv1', designerId: 'd_meher', itemType: 'maker', itemId: 'm_imran', note: 'Second colour runs deep, ask for a lighter strike. Allow a day of drying per colour.', createdAt: at(-24) },
    { id: 'sv2', designerId: 'd_meher', itemType: 'maker', itemId: 'm_shabana', note: 'For stitching. Not on Threadline yet.', createdAt: at(-25) },
    { id: 'sv3', designerId: 'd_meher', itemType: 'maker', itemId: 'm_bagru', note: 'Quoted ₹198/pc on the kurta brief. Did not book.', createdAt: at(-60) },
    { id: 'sv4', designerId: 'd_naina', itemType: 'material', itemId: 'mat_mul', createdAt: at(-15) },
    { id: 'sv5', designerId: 'd_naina', itemType: 'maker', itemId: 'm_bagru', note: 'Saved from Circle Pulse', createdAt: at(-3) },
  ];
  const boards: T.Board[] = [{ id: 'bd1', designerId: 'd_meher', name: 'SS27 indigo', createdAt: at(-15) }];
  const orderNotes: T.OrderNote[] = [{ id: 'on1', orderId: 'o_meher_1', designerId: 'd_meher', body: 'Indigo bled on 4 pieces when dried too fast. Ask Imran to dry each colour a full day.', createdAt: at(-24) }];

  let nId = 0;
  const notif = (recipientProfileId: string, event: string, title: string, body: string, deepLink: string, needsAction: boolean, days: number, read = false): T.Notification => ({ id: `n_${nId++}`, recipientProfileId, event, title, body, deepLink, needsAction, createdAt: at(days), readAt: read ? at(days) : undefined });
  const notifications: T.Notification[] = [
    notif('d_meher', 'sample_ready', 'Sample ready for TL-2026-0131', 'Imran Prints posted photos of your pre-production sample. Approving releases the next payment.', '/order/o_meher_2', true, 0),
    notif('d_kabir', 'delivered', 'Your shirts have arrived', 'Inspect within the window. If you do nothing, the balance is released when it ends.', '/order/o_kabir_1', true, 0, false),
    notif('m_imran', 'order_booked', 'Tara booked your quote', 'Confirm TL-2026-0142 within 17 hours to receive your material advance.', '/order/o_tara_1', true, 0),
    notif('m_imran', 'new_request', 'New request: dupattas for jury', 'Aisha, NIFT Mumbai · 60 pcs · needed in 26 days.', '/maker/request/b_aisha_1', true, 0, false),
    { ...notif('m_imran', 'message', 'New message', 'Hi Imran, can you source the chanderi too, or should I send it?', '/chat/cv_aisha_imran', false, 0), createdAt: at(0, -4) },
    notif('d_naina', 'circle_pulse', 'This week in your circles', 'Meher vouched for Imran Prints · Kabir added a natural dyer in Bagru.', '/circles', false, -1, false),
  ];

  const productionManagers: T.ProductionManager[] = [{ id: 'pm_priya', userId: 'u_pm', name: 'Priya Shah', region: 'Rajasthan', active: true }];

  const db: DB = {
    version: 5,
    settings: { ...defaultSettings },
    session: {},
    counters: { order: 150, dispute: 31 },
    users, designerProfiles, makerProfiles, makerContacts, verificationChecks, verificationDocuments, payoutAccounts, portfolio,
    circles, circleMembers, circlePosts, vouches, reviews, follows, posts, postLikes: [], materials, savedItems, boards,
    briefs, briefAttachments: [], briefMakers, briefQuestions: [
      { id: 'bq1', briefId: 'b_aisha_1', makerId: 'm_chhipa', question: 'Will the chanderi come pre-washed, or should we wash it?', createdAt: at(0, -3) },
    ],
    quotes, orders, stageUpdates, sampleReviews, changeRequests: [], conversations, messages, inspections, disputes: [], disputeEvents: [],
    managedOrders: [], productionManagers, payments, transactions, payouts, notifications, auditLog: [], recentViews: [
      { id: 'rv1', designerId: 'd_naina', makerId: 'm_imran', at: at(-1) }, { id: 'rv2', designerId: 'd_naina', makerId: 'm_chhipa', at: at(-2) },
    ], orderNotes, waMessages: [], waSessions: [],
  };
  // Makers use Threadline on WhatsApp: their notifications so far are already in the chat.
  fanOut(db, 0);
  db.waMessages.sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  return db;
}
