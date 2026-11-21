/**
 * Designer-side reads and commands: onboarding, discovery, trust, vouching, circles, My Book.
 * Every command checks the actor and enforces the same rules the Supabase functions will.
 */
import { z } from 'zod';
import { buildNetwork, trustFor, vouchBlocker, type Network, type TrustSummary } from '@/domain/trust';
import type * as T from '@/domain/types';
import type { DB } from '../local/store';
import { AppError, audit, newId, notify, nowIso, read, requireKind, write } from './core';

// ── Shared view helpers ─────────────────────────────────────────────────────
export interface PersonRef { id: T.ID; name: string; detail: string }

export function personOf(d: DB, designerId: T.ID): PersonRef {
  const p = d.designerProfiles.find((x) => x.id === designerId);
  if (!p) return { id: designerId, name: 'A designer', detail: '' };
  return { id: p.id, name: p.displayName, detail: [p.studioName, p.city].filter(Boolean).join(', ') };
}

function networkFor(d: DB, designerId: T.ID): Network {
  return buildNetwork(designerId, d.circleMembers);
}

export interface VouchView { vouch: T.Vouch; by: PersonRef; relation: 'you' | 'people' | 'friends' | 'other'; orderQty?: number }

export interface MakerCardVM {
  maker: T.MakerProfile;
  trust: TrustSummary;
  /** The one label explaining why this maker is shown (never fabricated). */
  why: string;
  saved: boolean;
  followed: boolean;
  freeCapacity: number;
}

function makerCard(d: DB, m: T.MakerProfile, me: T.ID, net: Network): MakerCardVM {
  const trust = trustFor(m, d.vouches, net);
  const names = trust.fromPeople.filter((v) => v.voucherDesignerId !== me).map((v) => personOf(d, v.voucherDesignerId).name);
  const why = trust.myVouch
    ? 'You vouched for them'
    : names.length
      ? `Vouched by ${names.slice(0, 2).join(' and ')}${names.length > 2 ? ` +${names.length - 2}` : ''}`
      : trust.fromFriends.length
        ? `Vouched in friends' circles (${trust.fromFriends.length})`
        : trust.verified
          ? `Verified · ${m.ordersCompleted} Threadline ${m.ordersCompleted === 1 ? 'order' : 'orders'}`
          : m.verificationStatus === 'unclaimed'
            ? 'Not yet on Threadline'
            : 'New on Threadline';
  return {
    maker: m,
    trust,
    why,
    saved: d.savedItems.some((s) => s.designerId === me && s.itemType === 'maker' && s.itemId === m.id),
    followed: d.follows.some((f) => f.followerProfileId === me && f.targetType === 'maker' && f.targetId === m.id),
    freeCapacity: m.monthlyCapacityPcs - m.capacityCommittedPcs,
  };
}

// ── Onboarding ──────────────────────────────────────────────────────────────
export const designerOnboardingSchema = z.object({
  displayName: z.string().trim().min(2, 'Enter your name.'),
  studioName: z.string().trim().max(80).optional(),
  intent: z.enum(['starting_label', 'working_in_fashion', 'student']).optional(),
  makes: z.array(z.string()).default([]),
  interestCrafts: z.array(z.string()).default([]),
  interestMaterials: z.array(z.string()).default([]),
  city: z.string().trim().max(60).optional(),
  cohortCode: z.string().trim().max(20).optional(),
});
export type DesignerOnboarding = z.input<typeof designerOnboardingSchema>;

export async function saveDesignerOnboarding(input: DesignerOnboarding, finish = false) {
  const v = designerOnboardingSchema.parse(input);
  return write((d) => {
    const a = requireKind(d, 'designer');
    const p = d.designerProfiles.find((x) => x.id === a.profileId)!;
    Object.assign(p, { ...v, studioName: v.studioName || p.studioName, city: v.city || p.city });
    let joined: T.Circle | undefined;
    if (v.cohortCode) {
      const c = d.circles.find((x) => x.joinCode.toLowerCase() === v.cohortCode!.toLowerCase());
      if (!c) throw new AppError('That code does not match a circle. Check it with your batch, or skip for now.', 'bad_code');
      if (!d.circleMembers.some((m) => m.circleId === c.id && m.profileId === p.id))
        d.circleMembers.push({ id: newId('cm'), circleId: c.id, profileId: p.id, profileKind: 'designer', role: 'member', joinedAt: nowIso() });
      joined = c;
    }
    const u = d.users.find((x) => x.id === a.userId)!;
    if (finish) u.onboardedAt = nowIso();
    if (v.city) u.city = v.city;
    return { joined };
  });
}

export async function getOnboardingState() {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const u = d.users.find((x) => x.id === a.userId)!;
    return { done: !!u.onboardedAt, profile: d.designerProfiles.find((x) => x.id === a.profileId)! };
  });
}

// ── Discover ────────────────────────────────────────────────────────────────
export const makerSearchSchema = z.object({
  q: z.string().default(''),
  crafts: z.array(z.string()).default([]),
  cities: z.array(z.string()).default([]),
  maxMoq: z.number().optional(),
  maxPricePaise: z.number().optional(),
  maxLeadDays: z.number().optional(),
  fabric: z.enum(['any', 'sources', 'job_work']).default('any'),
  trust: z.enum(['all', 'network', 'verified']).default('all'),
  sort: z.enum(['trust', 'price', 'lead', 'moq']).default('trust'),
});
export type MakerSearch = z.input<typeof makerSearchSchema>;

export async function searchMakers(input: MakerSearch): Promise<{ results: MakerCardVM[]; networkEmpty: boolean }> {
  const f = makerSearchSchema.parse(input);
  return read((d) => {
    const a = requireKind(d, 'designer');
    const net = networkFor(d, a.profileId);
    const q = f.q.trim().toLowerCase();
    let list = d.makerProfiles
      .filter((m) => m.verificationStatus !== 'suspended' && m.userId !== a.userId)
      .map((m) => makerCard(d, m, a.profileId, net))
      .filter(({ maker: m }) =>
        (!q || [m.businessName, m.city, m.area ?? '', ...m.crafts, ...m.services].some((s) => s.toLowerCase().includes(q))) &&
        (!f.crafts.length || m.crafts.some((c) => f.crafts.includes(c))) &&
        (!f.cities.length || f.cities.includes(m.city)) &&
        (f.maxMoq == null || m.moq <= f.maxMoq) &&
        (f.maxPricePaise == null || m.priceMinPaise <= f.maxPricePaise) &&
        (f.maxLeadDays == null || m.leadTimeDays <= f.maxLeadDays) &&
        (f.fabric === 'any' || (f.fabric === 'sources' ? m.fabricSourcing !== 'none' : true)),
      );
    const networkCount = list.filter((c) => c.trust.tier === 'network_vouch' || c.trust.tier === 'friend_of_circle').length;
    if (f.trust === 'network') list = list.filter((c) => c.trust.tier === 'network_vouch' || c.trust.tier === 'friend_of_circle');
    if (f.trust === 'verified') list = list.filter((c) => c.trust.verified);
    const tierRank = { network_vouch: 0, friend_of_circle: 1, verified: 2, none: 3 } as const;
    list.sort((x, y) => {
      if (f.sort === 'price') return x.maker.priceMinPaise - y.maker.priceMinPaise;
      if (f.sort === 'lead') return x.maker.leadTimeDays - y.maker.leadTimeDays;
      if (f.sort === 'moq') return x.maker.moq - y.maker.moq;
      return tierRank[x.trust.tier] - tierRank[y.trust.tier] || y.trust.orderBackedCount - x.trust.orderBackedCount || y.maker.ordersCompleted - x.maker.ordersCompleted;
    });
    return { results: list, networkEmpty: networkCount === 0 };
  });
}

export interface MakerProfileVM extends MakerCardVM {
  vouches: VouchView[];
  reviews: (T.Review & { by: PersonRef })[];
  portfolio: T.PortfolioItem[];
  posts: T.Post[];
  checks: T.VerificationCheck[];
  isOwn: boolean;
  canVouchExternal: string | null; // null = allowed, else the reason not
  hasOrderTogether: boolean;
}

/** Called once when a maker page opens (never from inside a query, which would loop). */
export async function recordView(makerId: T.ID) {
  return write((d) => {
    const a = requireKind(d, 'designer');
    d.recentViews = d.recentViews.filter((r) => !(r.designerId === a.profileId && r.makerId === makerId));
    d.recentViews.push({ id: newId('rv'), designerId: a.profileId, makerId, at: nowIso() });
    if (d.recentViews.length > 200) d.recentViews.shift();
  });
}

export async function getMaker(id: T.ID): Promise<MakerProfileVM> {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const m = d.makerProfiles.find((x) => x.id === id || x.slug === id);
    if (!m) throw new AppError('This maker page does not exist any more.', 'not_found');
    const net = networkFor(d, a.profileId);
    const card = makerCard(d, m, a.profileId, net);
    const me = d.designerProfiles.find((x) => x.id === a.profileId)!;
    const vouches: VouchView[] = d.vouches
      .filter((v) => v.makerId === m.id && v.status === 'active')
      .map((v) => {
        const relation: VouchView['relation'] = v.voucherDesignerId === a.profileId ? 'you' : net.people.has(v.voucherDesignerId) ? 'people' : net.friendsOfCircle.has(v.voucherDesignerId) ? 'friends' : 'other';
        const o = v.orderId ? d.orders.find((x) => x.id === v.orderId) : undefined;
        return { vouch: v, by: personOf(d, v.voucherDesignerId), relation, orderQty: o?.acceptedQuantity ?? o?.quantity };
      })
      .sort((x, y) => ['you', 'people', 'friends', 'other'].indexOf(x.relation) - ['you', 'people', 'friends', 'other'].indexOf(y.relation));
    return {
      ...card,
      vouches,
      reviews: d.reviews.filter((r) => r.makerId === m.id).map((r) => ({ ...r, by: personOf(d, r.designerId) })),
      portfolio: d.portfolio.filter((p) => p.makerId === m.id),
      posts: d.posts.filter((p) => p.makerId === m.id),
      checks: d.verificationChecks.filter((c) => c.makerId === m.id && c.passed),
      isOwn: !!m.userId && m.userId === a.userId,
      canVouchExternal: vouchBlocker(me, m, d.vouches, d.settings.maxExternalVouches, 'external'),
      hasOrderTogether: d.orders.some((o) => o.designerId === a.profileId && o.makerId === m.id),
    };
  });
}

export async function toggleSave(itemType: T.SavedItemType, itemId: T.ID, note?: string): Promise<boolean> {
  return write((d) => {
    const a = requireKind(d, 'designer');
    const i = d.savedItems.findIndex((s) => s.designerId === a.profileId && s.itemType === itemType && s.itemId === itemId);
    if (i >= 0) { d.savedItems.splice(i, 1); return false; }
    d.savedItems.push({ id: newId('sv'), designerId: a.profileId, itemType, itemId, note, createdAt: nowIso() });
    return true;
  });
}

export async function toggleFollow(targetType: T.Follow['targetType'], targetId: T.ID): Promise<boolean> {
  return write((d) => {
    const a = requireKind(d, 'designer');
    const i = d.follows.findIndex((f) => f.followerProfileId === a.profileId && f.targetType === targetType && f.targetId === targetId);
    if (i >= 0) { d.follows.splice(i, 1); return false; }
    d.follows.push({ id: newId('f'), followerProfileId: a.profileId, targetType, targetId, createdAt: nowIso() });
    return true;
  });
}

export interface PostVM { post: T.Post; maker: T.MakerProfile; liked: boolean; likes: number; saved: boolean; following: boolean }

export async function workFeed(opts: { following?: boolean; craft?: string } = {}): Promise<PostVM[]> {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const followed = new Set(d.follows.filter((f) => f.followerProfileId === a.profileId && f.targetType === 'maker').map((f) => f.targetId));
    return d.posts
      .filter((p) => (!opts.following || followed.has(p.makerId)) && (!opts.craft || p.madeWithTags.includes(opts.craft)))
      .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
      .map((post) => ({
        post,
        maker: d.makerProfiles.find((m) => m.id === post.makerId)!,
        liked: d.postLikes.some((l) => l.postId === post.id && l.profileId === a.profileId),
        likes: d.postLikes.filter((l) => l.postId === post.id).length,
        saved: d.savedItems.some((s) => s.designerId === a.profileId && s.itemType === 'post' && s.itemId === post.id),
        following: followed.has(post.makerId),
      }));
  });
}

export async function toggleLike(postId: T.ID): Promise<boolean> {
  return write((d) => {
    const a = requireKind(d, 'designer');
    const i = d.postLikes.findIndex((l) => l.postId === postId && l.profileId === a.profileId);
    if (i >= 0) { d.postLikes.splice(i, 1); return false; }
    d.postLikes.push({ id: newId('pl'), postId, profileId: a.profileId, createdAt: nowIso() });
    return true;
  });
}

export interface MaterialVM { material: T.Material; saved: boolean; following: boolean; supplier?: T.MakerProfile; relatedMakers: T.MakerProfile[] }

export async function listMaterials(q = ''): Promise<MaterialVM[]> {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const s = q.trim().toLowerCase();
    return d.materials
      .filter((m) => !s || [m.name, m.kind, m.fibre, m.originCity].some((x) => x.toLowerCase().includes(s)))
      .map((material) => materialVM(d, a.profileId, material));
  });
}

function materialVM(d: DB, me: T.ID, material: T.Material): MaterialVM {
  return {
    material,
    saved: d.savedItems.some((s) => s.designerId === me && s.itemType === 'material' && s.itemId === material.id),
    following: d.follows.some((f) => f.followerProfileId === me && f.targetType === 'material' && f.targetId === material.id),
    supplier: d.makerProfiles.find((m) => m.id === material.supplierMakerId),
    relatedMakers: d.makerProfiles.filter((m) => m.city === material.originCity || m.id === material.supplierMakerId).slice(0, 4),
  };
}

export async function getMaterial(id: T.ID): Promise<MaterialVM> {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const m = d.materials.find((x) => x.id === id);
    if (!m) throw new AppError('This material is no longer listed.', 'not_found');
    return materialVM(d, a.profileId, m);
  });
}

/** Swatch request: goes to the supplier as a message thread and a notification. Not a payment. */
export async function requestSwatch(materialId: T.ID, note: string) {
  const body = z.string().trim().min(3, 'Say what you need the swatch for.').max(500).parse(note);
  return write((d) => {
    const a = requireKind(d, 'designer');
    const m = d.materials.find((x) => x.id === materialId);
    if (!m) throw new AppError('This material is no longer listed.', 'not_found');
    if (!m.supplierMakerId) throw new AppError('No supplier on Threadline stocks this yet. Ask your circle who does.', 'no_supplier');
    let c = d.conversations.find((x) => x.designerId === a.profileId && x.makerId === m.supplierMakerId && !x.orderId);
    if (!c) { c = { id: newId('cv'), designerId: a.profileId, makerId: m.supplierMakerId, createdAt: nowIso() }; d.conversations.push(c); }
    d.messages.push({ id: newId('msg'), conversationId: c.id, senderProfileId: a.profileId, senderKind: 'designer', body: `Swatch request: ${m.name}. ${body}`, attachments: [], createdAt: nowIso() });
    c.lastMessageAt = nowIso();
    const me = personOf(d, a.profileId);
    notify(d, { recipientProfileId: m.supplierMakerId, event: 'swatch_request', title: `Swatch request: ${m.name}`, body: `${me.name} (${me.detail}) asked for a swatch.`, deepLink: '/account/messages', needsAction: true });
    return c.id;
  });
}

export interface ClusterVM { city: string; lat: number; lng: number; makers: MakerCardVM[]; crafts: string[] }

export async function craftClusters(): Promise<ClusterVM[]> {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const net = networkFor(d, a.profileId);
    const by = new Map<string, ClusterVM>();
    for (const m of d.makerProfiles) {
      if (!m.geo || m.verificationStatus === 'suspended' || m.userId === a.userId) continue;
      const key = m.city;
      const c = by.get(key) ?? { city: key, lat: m.geo.lat, lng: m.geo.lng, makers: [], crafts: [] };
      c.makers.push(makerCard(d, m, a.profileId, net));
      for (const cr of m.crafts) if (!c.crafts.includes(cr)) c.crafts.push(cr);
      by.set(key, c);
    }
    return [...by.values()].sort((x, y) => y.makers.length - x.makers.length);
  });
}

// ── Vouching ────────────────────────────────────────────────────────────────
export const vouchSchema = z.object({
  line: z.string().trim().min(10, 'Say in one line what they are good at (at least 10 characters).').max(280),
  strengths: z.array(z.string()).max(4).default([]),
});

export async function vouchForMaker(makerId: T.ID, input: z.input<typeof vouchSchema>) {
  const v = vouchSchema.parse(input);
  return write((d) => {
    const a = requireKind(d, 'designer');
    const me = d.designerProfiles.find((x) => x.id === a.profileId)!;
    const m = d.makerProfiles.find((x) => x.id === makerId);
    if (!m) throw new AppError('This maker page does not exist any more.', 'not_found');
    // A completed order together makes the vouch order-backed; otherwise it is labelled external.
    const order = d.orders.find((o) => o.designerId === me.id && o.makerId === m.id && ['accepted', 'reviewed', 'closed'].includes(o.status));
    const kind: T.VouchKind = order ? 'order_backed' : 'external';
    const blocked = vouchBlocker(me, m, d.vouches, d.settings.maxExternalVouches, kind);
    if (blocked) throw new AppError(blocked, 'vouch_blocked');
    const vouch: T.Vouch = { id: newId('v'), voucherDesignerId: me.id, makerId: m.id, kind, orderId: order?.id, line: v.line, strengths: v.strengths, status: 'active', createdAt: nowIso() };
    d.vouches.push(vouch);
    for (const cm of d.circleMembers.filter((x) => x.profileId === me.id))
      d.circlePosts.push({ id: newId('cp'), circleId: cm.circleId, authorProfileId: me.id, authorKind: 'designer', kind: 'vouch', body: `Vouched for ${m.businessName}: "${v.line}"`, makerId: m.id, createdAt: nowIso() });
    if (m.userId) notify(d, { recipientProfileId: m.id, event: 'vouched', title: `${me.displayName} vouched for you`, body: `"${v.line}"`, needsAction: false });
    audit(d, { actorId: a.userId, action: 'vouch.create', entity: 'vouch', entityId: vouch.id, after: vouch });
    return vouch;
  });
}

export const inviteMakerSchema = z.object({
  businessName: z.string().trim().min(2, 'Enter their name or business name.'),
  craft: z.string().min(1, 'Pick what they do.'),
  city: z.string().trim().min(2, 'Enter their city.'),
  phone: z.string().transform((s) => s.replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, '')).refine((s) => /^[6-9]\d{9}$/.test(s), 'Enter their 10-digit mobile number so they can claim the page.'),
});

/** Vouch for a maker who is not on Threadline yet: creates an unclaimed page they can claim. */
export async function inviteAndVouch(maker: z.input<typeof inviteMakerSchema>, v: z.input<typeof vouchSchema>) {
  const mk = inviteMakerSchema.parse(maker);
  const vv = vouchSchema.parse(v);
  return write((d) => {
    const a = requireKind(d, 'designer');
    const me = d.designerProfiles.find((x) => x.id === a.profileId)!;
    const phone = `+91${mk.phone}`;
    if (d.users.some((u) => u.id === a.userId && u.phone === phone)) throw new AppError('You cannot vouch for your own maker page.', 'vouch_blocked');
    const existing = d.makerContacts.find((c) => c.phone === phone);
    const makerId = existing?.makerId ?? newId('m');
    if (!existing) {
      d.makerProfiles.push({
        id: makerId, slug: `${mk.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${makerId.slice(-4)}`, businessName: mk.businessName, businessType: 'unit',
        crafts: [mk.craft], services: [], city: mk.city, moq: 0, leadTimeDays: 0, priceMinPaise: 0, priceMaxPaise: 0, priceUnit: 'pc', monthlyCapacityPcs: 0,
        capacityCommittedPcs: 0, fabricSourcing: 'none', languages: [], verificationStatus: 'unclaimed', ordersCompleted: 0, createdByDesignerId: me.id, isDemo: false, createdAt: nowIso(),
      });
      d.makerContacts.push({ makerId, phone, whatsapp: phone });
    }
    const m = d.makerProfiles.find((x) => x.id === makerId)!;
    const blocked = vouchBlocker(me, m, d.vouches, d.settings.maxExternalVouches, 'external');
    if (blocked) throw new AppError(blocked, 'vouch_blocked');
    d.vouches.push({ id: newId('v'), voucherDesignerId: me.id, makerId, kind: 'external', line: vv.line, strengths: vv.strengths, status: 'active', createdAt: nowIso() });
    return { makerId, claimLink: `threadline://claim/${m.slug}` };
  });
}

export async function withdrawVouch(vouchId: T.ID) {
  return write((d) => {
    const a = requireKind(d, 'designer');
    const v = d.vouches.find((x) => x.id === vouchId);
    if (!v || v.voucherDesignerId !== a.profileId) throw new AppError('Only the person who vouched can withdraw it.', 'forbidden');
    v.status = 'removed';
    audit(d, { actorId: a.userId, action: 'vouch.withdraw', entity: 'vouch', entityId: v.id });
  });
}

export async function myVouches() {
  return read((d) => {
    const a = requireKind(d, 'designer');
    return d.vouches
      .filter((v) => v.voucherDesignerId === a.profileId && v.status === 'active')
      .map((v) => ({ vouch: v, maker: d.makerProfiles.find((m) => m.id === v.makerId)! }));
  });
}

/** Makers already on Threadline that a designer can pick when seeding vouches. */
export async function vouchCandidates(q: string) {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const s = q.trim().toLowerCase();
    return d.makerProfiles
      .filter((m) => m.userId !== a.userId && m.verificationStatus !== 'suspended')
      .filter((m) => !s || m.businessName.toLowerCase().includes(s) || m.city.toLowerCase().includes(s) || m.crafts.some((c) => c.toLowerCase().includes(s)))
      .slice(0, 8)
      .map((m) => ({ maker: m, alreadyVouched: d.vouches.some((v) => v.voucherDesignerId === a.profileId && v.makerId === m.id && v.status === 'active') }));
  });
}

// ── Circles ─────────────────────────────────────────────────────────────────
export interface CircleVM { circle: T.Circle; members: number; isMember: boolean; newVouches: number; openAsks: number; friendsInside: number }

function circleVM(d: DB, me: T.ID, c: T.Circle, net: Network): CircleVM {
  const mem = d.circleMembers.filter((m) => m.circleId === c.id);
  const weekAgo = Date.now() - 7 * 86400000;
  const posts = d.circlePosts.filter((p) => p.circleId === c.id);
  return {
    circle: c,
    members: mem.length,
    isMember: mem.some((m) => m.profileId === me),
    newVouches: posts.filter((p) => p.kind === 'vouch' && new Date(p.createdAt).getTime() > weekAgo).length,
    openAsks: posts.filter((p) => p.kind === 'ask' && !posts.some((x) => x.parentId === p.id)).length,
    friendsInside: mem.filter((m) => net.people.has(m.profileId)).length,
  };
}

export async function circlesOverview() {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const net = networkFor(d, a.profileId);
    const all = d.circles.map((c) => circleVM(d, a.profileId, c, net));
    const mine = all.filter((c) => c.isMember);
    const me = d.designerProfiles.find((x) => x.id === a.profileId)!;
    const suggested = all
      .filter((c) => !c.isMember)
      .map((c) => ({ ...c, reason: c.friendsInside ? `${c.friendsInside} people you know are here` : c.circle.city && c.circle.city === me.city ? `In ${me.city}` : me.interestCrafts.some((cr) => c.circle.name.toLowerCase().includes(cr.split(' ')[0].toLowerCase())) ? 'Matches a craft you picked' : 'Open to join' }))
      .sort((x, y) => y.friendsInside - x.friendsInside);
    const myCircleIds = new Set(mine.map((c) => c.circle.id));
    const feed = d.circlePosts
      .filter((p) => myCircleIds.has(p.circleId) && !p.parentId)
      .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
      .slice(0, 30)
      .map((p) => feedItem(d, p));
    return { mine, suggested, feed };
  });
}

function feedItem(d: DB, p: T.CirclePost) {
  const author = p.authorKind === 'designer' ? personOf(d, p.authorProfileId) : { id: p.authorProfileId, name: d.makerProfiles.find((m) => m.id === p.authorProfileId)?.businessName ?? 'A maker', detail: 'Maker' };
  return {
    post: p,
    author,
    circle: d.circles.find((c) => c.id === p.circleId)!,
    maker: p.makerId ? d.makerProfiles.find((m) => m.id === p.makerId) : undefined,
    answers: d.circlePosts.filter((x) => x.parentId === p.id).map((x) => ({ post: x, author: x.authorKind === 'designer' ? personOf(d, x.authorProfileId) : { id: x.authorProfileId, name: 'Maker', detail: '' }, maker: x.makerId ? d.makerProfiles.find((m) => m.id === x.makerId) : undefined })),
  };
}
export type FeedItem = ReturnType<typeof feedItem>;

export async function getCircle(id: T.ID) {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const c = d.circles.find((x) => x.id === id);
    if (!c) throw new AppError('This circle no longer exists.', 'not_found');
    const net = networkFor(d, a.profileId);
    const vm = circleVM(d, a.profileId, c, net);
    const members = d.circleMembers.filter((m) => m.circleId === c.id).map((m) => (m.profileKind === 'designer' ? { ...personOf(d, m.profileId), kind: 'designer' as const } : { id: m.profileId, name: d.makerProfiles.find((x) => x.id === m.profileId)?.businessName ?? 'Maker', detail: 'Maker', kind: 'maker' as const }));
    const memberIds = new Set(d.circleMembers.filter((m) => m.circleId === c.id).map((m) => m.profileId));
    const recommended = d.makerProfiles
      .map((m) => ({ maker: m, vouchers: d.vouches.filter((v) => v.makerId === m.id && v.status === 'active' && memberIds.has(v.voucherDesignerId)).map((v) => personOf(d, v.voucherDesignerId).name) }))
      .filter((x) => x.vouchers.length)
      .sort((x, y) => y.vouchers.length - x.vouchers.length);
    const feed = vm.isMember ? d.circlePosts.filter((p) => p.circleId === c.id && !p.parentId).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((p) => feedItem(d, p)) : [];
    return { ...vm, members, recommended, feed };
  });
}

export async function joinCircle(idOrCode: string) {
  return write((d) => {
    const a = requireKind(d, 'designer');
    const c = d.circles.find((x) => x.id === idOrCode || x.joinCode.toLowerCase() === idOrCode.trim().toLowerCase());
    if (!c) throw new AppError('That code does not match a circle. Check it with whoever invited you.', 'bad_code');
    if (!d.circleMembers.some((m) => m.circleId === c.id && m.profileId === a.profileId))
      d.circleMembers.push({ id: newId('cm'), circleId: c.id, profileId: a.profileId, profileKind: 'designer', role: 'member', joinedAt: nowIso() });
    return c;
  });
}

export async function leaveCircle(id: T.ID) {
  return write((d) => {
    const a = requireKind(d, 'designer');
    d.circleMembers = d.circleMembers.filter((m) => !(m.circleId === id && m.profileId === a.profileId));
  });
}

export async function postToCircle(circleId: T.ID, body: string, opts: { parentId?: T.ID; makerId?: T.ID } = {}) {
  const text = z.string().trim().min(5, 'Write a little more so people can help.').max(600).parse(body);
  return write((d) => {
    const a = requireKind(d, 'designer');
    if (!d.circleMembers.some((m) => m.circleId === circleId && m.profileId === a.profileId)) throw new AppError('Join this circle to post in it.', 'forbidden');
    const parent = opts.parentId ? d.circlePosts.find((p) => p.id === opts.parentId) : undefined;
    d.circlePosts.push({ id: newId('cp'), circleId, authorProfileId: a.profileId, authorKind: 'designer', kind: parent ? 'answer' : 'ask', parentId: parent?.id, body: text, makerId: opts.makerId, createdAt: nowIso() });
    if (parent && parent.authorProfileId !== a.profileId)
      notify(d, { recipientProfileId: parent.authorProfileId, event: 'circle_answer', title: 'Someone answered your question', body: text.slice(0, 120), deepLink: `/circle/${circleId}`, needsAction: false });
  });
}

/** Save a circle answer to My Book so it is there for the next order. */
export async function saveAnswer(postId: T.ID) {
  return toggleSave('answer', postId);
}

// ── Home and My Book ────────────────────────────────────────────────────────
export async function designerHome() {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const me = d.designerProfiles.find((x) => x.id === a.profileId)!;
    const net = networkFor(d, a.profileId);
    const followed = new Set(d.follows.filter((f) => f.followerProfileId === me.id && f.targetType === 'maker').map((f) => f.targetId));
    const card = (m: T.MakerProfile) => makerCard(d, m, me.id, net);
    const weekAgo = Date.now() - 14 * 86400000;
    const myCircleIds = new Set(d.circleMembers.filter((m) => m.profileId === me.id).map((m) => m.circleId));
    return {
      me,
      drafts: d.briefs.filter((b) => b.designerId === me.id && b.status === 'draft'),
      openBriefs: d.briefs.filter((b) => b.designerId === me.id && ['sent', 'quoting', 'quotes_ready'].includes(b.status)),
      activeOrders: d.orders
        .filter((o) => o.designerId === me.id && !['closed', 'cancelled', 'part_refunded', 'reviewed'].includes(o.status))
        .map((o) => ({ order: o, maker: d.makerProfiles.find((m) => m.id === o.makerId)!, brief: d.briefs.find((b) => b.id === o.briefId)!, last: d.stageUpdates.filter((u) => u.orderId === o.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0] })),
      newFromFollowed: d.posts.filter((p) => followed.has(p.makerId)).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 6).map((p) => ({ post: p, maker: d.makerProfiles.find((m) => m.id === p.makerId)! })),
      pulse: d.circlePosts.filter((p) => myCircleIds.has(p.circleId) && !p.parentId && new Date(p.createdAt).getTime() > weekAgo).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 4).map((p) => feedItem(d, p)),
      recommended: d.makerProfiles.filter((m) => m.userId !== a.userId).map(card).filter((c) => c.trust.tier === 'network_vouch' || c.trust.tier === 'friend_of_circle').slice(0, 6),
      recent: d.recentViews.filter((r) => r.designerId === me.id).sort((x, y) => y.at.localeCompare(x.at)).slice(0, 6).map((r) => d.makerProfiles.find((m) => m.id === r.makerId)).filter((m): m is T.MakerProfile => !!m).map(card),
      saved: d.savedItems.filter((s) => s.designerId === me.id && s.itemType === 'maker').slice(-6).map((s) => d.makerProfiles.find((m) => m.id === s.itemId)).filter((m): m is T.MakerProfile => !!m).map(card),
      savedMaterials: d.savedItems.filter((s) => s.designerId === me.id && s.itemType === 'material').map((s) => d.materials.find((m) => m.id === s.itemId)).filter((m): m is T.Material => !!m),
      hasNetwork: net.people.size > 0,
    };
  });
}

export async function myBook() {
  return read((d) => {
    const a = requireKind(d, 'designer');
    const me = a.profileId;
    const net = networkFor(d, me);
    const saved = d.savedItems.filter((s) => s.designerId === me);
    const makers = saved.filter((s) => s.itemType === 'maker').map((s) => {
      const m = d.makerProfiles.find((x) => x.id === s.itemId)!;
      const orders = d.orders.filter((o) => o.designerId === me && o.makerId === m.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
      const last = orders[0];
      const quote = last ? d.quotes.find((q) => q.id === last.quoteId) : undefined;
      const myVouch = d.vouches.find((v) => v.voucherDesignerId === me && v.makerId === m.id && v.status === 'active');
      const lastQuoteNotBooked = !last ? d.quotes.filter((q) => q.makerId === m.id && d.briefs.some((b) => b.id === q.briefId && b.designerId === me)).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0] : undefined;
      return { saved: s, card: makerCard(d, m, me, net), lastOrder: last, lastQuote: quote, myVouch, lastQuoteNotBooked, notes: last ? d.orderNotes.filter((n) => n.orderId === last.id) : [] };
    });
    const materials = saved.filter((s) => s.itemType === 'material').map((s) => ({ saved: s, material: d.materials.find((x) => x.id === s.itemId)! })).filter((x) => x.material);
    const posts = saved.filter((s) => s.itemType === 'post').map((s) => ({ saved: s, post: d.posts.find((x) => x.id === s.itemId)! })).filter((x) => x.post);
    const answers = saved.filter((s) => s.itemType === 'answer').map((s) => d.circlePosts.find((x) => x.id === s.itemId)).filter((x): x is T.CirclePost => !!x).map((p) => feedItem(d, p));
    const orders = d.orders.filter((o) => o.designerId === me).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((o) => ({
      order: o, maker: d.makerProfiles.find((m) => m.id === o.makerId)!, brief: d.briefs.find((b) => b.id === o.briefId)!, quote: d.quotes.find((q) => q.id === o.quoteId)!, notes: d.orderNotes.filter((n) => n.orderId === o.id),
    }));
    const quotes = d.quotes.filter((q) => d.briefs.some((b) => b.id === q.briefId && b.designerId === me)).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((q) => ({ quote: q, maker: d.makerProfiles.find((m) => m.id === q.makerId)!, brief: d.briefs.find((b) => b.id === q.briefId)! }));
    const boards = d.boards.filter((b) => b.designerId === me).map((b) => ({ board: b, items: saved.filter((s) => s.boardId === b.id).length }));
    return { makers, materials, posts, answers, orders, quotes, boards };
  });
}

export async function updateSavedNote(savedId: T.ID, note: string) {
  const text = z.string().max(500).parse(note);
  return write((d) => {
    const a = requireKind(d, 'designer');
    const s = d.savedItems.find((x) => x.id === savedId && x.designerId === a.profileId);
    if (!s) throw new AppError('That saved item is not in your book.', 'not_found');
    s.note = text.trim() || undefined;
  });
}

export async function createBoard(name: string) {
  const n = z.string().trim().min(2, 'Name the board.').max(40).parse(name);
  return write((d) => {
    const a = requireKind(d, 'designer');
    const b = { id: newId('bd'), designerId: a.profileId, name: n, createdAt: nowIso() };
    d.boards.push(b);
    return b;
  });
}

export async function moveToBoard(savedId: T.ID, boardId: T.ID | undefined) {
  return write((d) => {
    const a = requireKind(d, 'designer');
    const s = d.savedItems.find((x) => x.id === savedId && x.designerId === a.profileId);
    if (!s) throw new AppError('That saved item is not in your book.', 'not_found');
    if (boardId && !d.boards.some((b) => b.id === boardId && b.designerId === a.profileId)) throw new AppError('That board is not yours.', 'forbidden');
    s.boardId = boardId;
  });
}

export async function addOrderNote(orderId: T.ID, body: string) {
  const text = z.string().trim().min(3, 'Write a short note.').max(500).parse(body);
  return write((d) => {
    const a = requireKind(d, 'designer');
    if (!d.orders.some((o) => o.id === orderId && o.designerId === a.profileId)) throw new AppError('That order is not yours.', 'forbidden');
    d.orderNotes.push({ id: newId('on'), orderId, designerId: a.profileId, body: text, createdAt: nowIso() });
  });
}
