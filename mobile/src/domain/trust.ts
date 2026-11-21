import type { CircleMember, DesignerProfile, ID, MakerProfile, Vouch } from './types';

/**
 * Trust graph. "Vouched by people you know" = a designer who shares one of your circles (or you).
 * "Friend of your circle" = a designer in a circle that one of your circle-mates belongs to.
 * Vouches are never fabricated: every label below is derived from real vouch rows.
 */
export interface Network {
  me: ID;
  /** Designers who share at least one circle with me (excluding me). */
  people: Set<ID>;
  /** Designers two hops away, excluding `people` and me. */
  friendsOfCircle: Set<ID>;
}

export function buildNetwork(me: ID, members: CircleMember[]): Network {
  const myCircles = new Set(members.filter((m) => m.profileId === me).map((m) => m.circleId));
  const people = new Set(members.filter((m) => myCircles.has(m.circleId) && m.profileId !== me && m.profileKind === 'designer').map((m) => m.profileId));
  const theirCircles = new Set(members.filter((m) => people.has(m.profileId) && !myCircles.has(m.circleId)).map((m) => m.circleId));
  const friendsOfCircle = new Set(
    members.filter((m) => theirCircles.has(m.circleId) && m.profileKind === 'designer' && m.profileId !== me && !people.has(m.profileId)).map((m) => m.profileId),
  );
  return { me, people, friendsOfCircle };
}

export type TrustTier = 'network_vouch' | 'friend_of_circle' | 'verified' | 'none';

export interface TrustSummary {
  tier: TrustTier;
  myVouch?: Vouch;
  fromPeople: Vouch[]; // vouches from people I know (incl. mine)
  fromFriends: Vouch[];
  orderBackedCount: number;
  externalCount: number;
  totalVouches: number;
  verified: boolean;
  isNew: boolean;
  ordersCompleted: number;
}

export function trustFor(maker: MakerProfile, vouches: Vouch[], net: Network | null): TrustSummary {
  const active = vouches.filter((v) => v.makerId === maker.id && v.status === 'active');
  const myVouch = net ? active.find((v) => v.voucherDesignerId === net.me) : undefined;
  const fromPeople = net ? active.filter((v) => v.voucherDesignerId === net.me || net.people.has(v.voucherDesignerId)) : [];
  const fromFriends = net ? active.filter((v) => net.friendsOfCircle.has(v.voucherDesignerId)) : [];
  const verified = maker.verificationStatus === 'verified';
  const tier: TrustTier = fromPeople.length ? 'network_vouch' : fromFriends.length ? 'friend_of_circle' : verified ? 'verified' : 'none';
  return {
    tier,
    myVouch,
    fromPeople,
    fromFriends,
    orderBackedCount: active.filter((v) => v.kind === 'order_backed').length,
    externalCount: active.filter((v) => v.kind === 'external').length,
    totalVouches: active.length,
    verified,
    isNew: maker.verificationStatus === 'new' || maker.verificationStatus === 'pending',
    ordersCompleted: maker.ordersCompleted,
  };
}

export type VouchError = 'self' | 'duplicate' | 'external_limit' | 'unclaimed_ok';

/** Guardrails (IA flow 11): real identity, limited off-platform vouches, makers cannot vouch for themselves. */
export function vouchBlocker(
  designer: Pick<DesignerProfile, 'id' | 'userId'>,
  maker: Pick<MakerProfile, 'id' | 'userId'>,
  existing: Vouch[],
  maxExternal: number,
  kind: Vouch['kind'],
): string | null {
  if (maker.userId && maker.userId === designer.userId) return 'You cannot vouch for your own maker page.';
  if (existing.some((v) => v.voucherDesignerId === designer.id && v.makerId === maker.id && v.status === 'active'))
    return 'You have already vouched for this maker.';
  if (kind === 'external') {
    const n = existing.filter((v) => v.voucherDesignerId === designer.id && v.kind === 'external' && v.status === 'active').length;
    if (n >= maxExternal) return `You can vouch for up to ${maxExternal} makers from outside Threadline. Vouches after a Threadline order are not limited.`;
  }
  return null;
}
