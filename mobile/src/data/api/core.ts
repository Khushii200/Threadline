import { LOCAL_LATENCY_MS } from '../backend';
import { commit, getDb, loadDb, newId, nowIso, type DB } from '../local/store';
import { fanOut } from '../whatsapp/outbound';
import type { AuditEntry, ID, Notification, ProfileKind } from '@/domain/types';

/** A user-facing error: the message is shown as-is, so it must say what happened and how to fix it. */
export class AppError extends Error {
  constructor(message: string, public code: string = 'app_error') {
    super(message);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Read from the local store with realistic latency. */
export async function read<R>(fn: (d: DB) => R): Promise<R> {
  await loadDb();
  await wait(LOCAL_LATENCY_MS);
  return fn(getDb());
}

/**
 * Write atomically through the domain rules. Throws AppError on rule violations.
 * Notifications created for makers go out on WhatsApp in the same transaction.
 */
export async function write<R>(fn: (d: DB) => R): Promise<R> {
  await loadDb();
  await wait(LOCAL_LATENCY_MS);
  return commit((d) => {
    const from = d.notifications.length;
    const r = fn(d);
    fanOut(d, from);
    return r;
  });
}

export { newId, nowIso };

export interface Actor {
  userId: ID;
  profileId: ID;
  kind: ProfileKind | 'ops';
}

/** Resolve the signed-in actor from the session. Every command checks permissions with this. */
export function actorOf(d: DB): Actor {
  const u = d.users.find((x) => x.id === d.session.userId);
  if (!u) throw new AppError('Your session has ended. Log in again.', 'unauthenticated');
  if (!u.activeProfileId || !u.activeProfileKind) {
    if (u.appRole !== 'user') return { userId: u.id, profileId: u.id, kind: 'ops' };
    throw new AppError('Choose how you are joining first.', 'no_profile');
  }
  return { userId: u.id, profileId: u.activeProfileId, kind: u.activeProfileKind };
}

export function requireKind(d: DB, kind: ProfileKind | 'ops'): Actor {
  const a = actorOf(d);
  if (kind === 'ops') {
    const u = d.users.find((x) => x.id === a.userId)!;
    if (u.appRole === 'user') throw new AppError('This area is for the Threadline team only.', 'forbidden');
    return { ...a, kind: 'ops' };
  }
  if (a.kind !== kind) throw new AppError(`Switch to your ${kind} profile to do this.`, 'wrong_mode');
  return a;
}

export function notify(d: DB, n: Omit<Notification, 'id' | 'createdAt'>) {
  d.notifications.push({ ...n, id: newId('n'), createdAt: nowIso() });
}

export function audit(d: DB, e: Omit<AuditEntry, 'id' | 'createdAt'>) {
  d.auditLog.push({ ...e, id: newId('al'), createdAt: nowIso() });
}
