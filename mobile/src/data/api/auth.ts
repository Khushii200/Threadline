import { z } from 'zod';
import { DEV_OTP } from '../backend';
import { AppError, newId, nowIso, read, write } from './core';
import type { DesignerProfile, ID, MakerProfile, ProfileKind, UserAccount } from '@/domain/types';

export const OTP_TTL_MIN = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_SECONDS = 30;

/** Indian mobile numbers: 10 digits starting 6–9. Accepts spaces and an optional +91. */
export const phoneSchema = z
  .string()
  .transform((s) => s.replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, ''))
  .refine((s) => /^[6-9]\d{9}$/.test(s), 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.')
  .transform((s) => `+91${s}`);

export const otpSchema = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.');

export async function requestOtp(rawPhone: string): Promise<{ phone: string; resendAt: string; devCode: string }> {
  const phone = phoneSchema.parse(rawPhone);
  return write((d) => {
    const prev = d.session.otp;
    if (prev && prev.phone === phone) {
      const wait = new Date(prev.sentAt).getTime() + OTP_RESEND_SECONDS * 1000 - Date.now();
      if (wait > 0) throw new AppError(`You can ask for a new code in ${Math.ceil(wait / 1000)} seconds.`, 'otp_cooldown');
    }
    const sentAt = nowIso();
    // Local development: no SMS provider. The code is fixed and shown on screen as a test code.
    d.session.otp = { phone, code: DEV_OTP, sentAt, attempts: 0, expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60000).toISOString() };
    return { phone, resendAt: new Date(Date.now() + OTP_RESEND_SECONDS * 1000).toISOString(), devCode: DEV_OTP };
  });
}

export async function verifyOtp(code: string): Promise<{ user: UserAccount; isNew: boolean }> {
  otpSchema.parse(code);
  // A wrong code must still be recorded (attempt count), so the transaction returns a result
  // instead of throwing — a throw would roll back the attempt counter.
  type Outcome = { ok: true; user: UserAccount; isNew: boolean } | { ok: false; message: string; code: string };
  const out = await write<Outcome>((d) => {
    const otp = d.session.otp;
    if (!otp) return { ok: false, message: 'Ask for a code first.', code: 'otp_missing' };
    if (new Date(otp.expiresAt).getTime() < Date.now()) return { ok: false, message: 'This code has expired. Ask for a new one.', code: 'otp_expired' };
    if (otp.attempts >= OTP_MAX_ATTEMPTS) return { ok: false, message: 'Too many wrong codes. Ask for a new one.', code: 'otp_locked' };
    if (otp.code !== code) {
      otp.attempts += 1;
      const left = OTP_MAX_ATTEMPTS - otp.attempts;
      return left > 0
        ? { ok: false, message: `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`, code: 'otp_wrong' }
        : { ok: false, message: 'Too many wrong codes. Ask for a new one.', code: 'otp_locked' };
    }
    let user = d.users.find((u) => u.phone === otp.phone);
    const isNew = !user;
    if (!user) {
      user = { id: newId('u'), phone: otp.phone, fullName: '', preferredLanguage: 'en', appRole: 'user', isDemo: false, createdAt: nowIso() };
      d.users.push(user);
    }
    d.session = { userId: user.id };
    return { ok: true, user, isNew };
  });
  if (!out.ok) throw new AppError(out.message, out.code);
  return { user: out.user, isNew: out.isNew };
}

export async function signOut() {
  return write((d) => {
    d.session = {};
  });
}

/** Developer-only: sign in as a seeded demo person (labelled in the UI). */
/** Someone signing up from the maker door: makers use Threadline on WhatsApp, so no role screen. */
export async function markMakerSignup() {
  return write((d) => {
    const user = d.users.find((u) => u.id === d.session.userId);
    if (!user) throw new AppError('Your session has ended. Log in again.', 'unauthenticated');
    if (!user.activeProfileKind) user.joinIntent = 'maker';
  });
}

export async function demoSignIn(userId: ID) {
  return write((d) => {
    if (!d.users.some((u) => u.id === userId && u.isDemo)) throw new AppError('That demo account does not exist.');
    d.session = { userId };
  });
}

export interface SessionView {
  user: UserAccount;
  designers: DesignerProfile[];
  makers: MakerProfile[];
  activeKind?: ProfileKind;
  activeDesigner?: DesignerProfile;
  activeMaker?: MakerProfile;
  isOps: boolean;
}

export async function getSession(): Promise<SessionView | null> {
  return read((d) => {
    const user = d.users.find((u) => u.id === d.session.userId);
    if (!user) return null;
    const designers = d.designerProfiles.filter((p) => p.userId === user.id);
    const makers = d.makerProfiles.filter((p) => p.userId === user.id);
    return {
      user,
      designers,
      makers,
      activeKind: user.activeProfileKind,
      activeDesigner: user.activeProfileKind === 'designer' ? designers.find((p) => p.id === user.activeProfileId) : undefined,
      activeMaker: user.activeProfileKind === 'maker' ? makers.find((p) => p.id === user.activeProfileId) : undefined,
      isOps: user.appRole !== 'user',
    };
  });
}

/** Role selection: creates the first profile for this account. Onboarding fills in the rest. */
export async function chooseRole(kind: ProfileKind, name: string): Promise<ID> {
  const fullName = z.string().trim().min(2, 'Enter your name.').max(80).parse(name);
  return write((d) => {
    const user = d.users.find((u) => u.id === d.session.userId);
    if (!user) throw new AppError('Your session has ended. Log in again.', 'unauthenticated');
    user.fullName = user.fullName || fullName;
    const id = newId(kind === 'designer' ? 'd' : 'm');
    if (kind === 'designer') {
      d.designerProfiles.push({ id, userId: user.id, displayName: fullName.split(' ')[0], makes: [], interestCrafts: [], interestMaterials: [], ordersPlaced: 0, isDemo: false, createdAt: nowIso() });
    } else {
      d.makerProfiles.push({
        id, userId: user.id, slug: `${fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id.slice(-4)}`, businessName: '', ownerName: fullName, businessType: 'unit',
        crafts: [], services: [], city: '', moq: 0, leadTimeDays: 0, priceMinPaise: 0, priceMaxPaise: 0, priceUnit: 'pc', monthlyCapacityPcs: 0, capacityCommittedPcs: 0,
        fabricSourcing: 'none', languages: [], verificationStatus: 'new', ordersCompleted: 0, isDemo: false, createdAt: nowIso(),
      });
    }
    user.activeProfileId = id;
    user.activeProfileKind = kind;
    return id;
  });
}

export async function switchProfile(profileId: ID) {
  return write((d) => {
    const user = d.users.find((u) => u.id === d.session.userId);
    if (!user) throw new AppError('Your session has ended. Log in again.', 'unauthenticated');
    const designer = d.designerProfiles.find((p) => p.id === profileId && p.userId === user.id);
    const maker = d.makerProfiles.find((p) => p.id === profileId && p.userId === user.id);
    if (!designer && !maker) throw new AppError('That profile is not on your account.', 'forbidden');
    user.activeProfileId = profileId;
    user.activeProfileKind = designer ? 'designer' : 'maker';
  });
}

export async function listDemoAccounts() {
  return read((d) =>
    d.users
      .filter((u) => u.isDemo)
      .map((u) => ({ id: u.id, name: u.fullName, role: u.appRole !== 'user' ? u.appRole : u.activeProfileKind ?? 'user', phone: u.phone })),
  );
}
