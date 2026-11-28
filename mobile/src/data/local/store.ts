import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultSettings, type BusinessSettings } from '@/domain/settings';
import type * as T from '@/domain/types';
import { buildSeed } from './seed';

/**
 * Local development backend: a table store with the same shape as the Postgres schema,
 * persisted to AsyncStorage (localStorage on web). Used when Supabase credentials are absent.
 * Every write goes through `commit`, which persists and notifies subscribers — data survives
 * restarts. This is not a mock: commands enforce the same domain rules as the Edge Functions.
 */
export interface Tables {
  users: T.UserAccount[];
  designerProfiles: T.DesignerProfile[];
  makerProfiles: T.MakerProfile[];
  makerContacts: T.MakerContact[];
  verificationChecks: T.VerificationCheck[];
  verificationDocuments: T.VerificationDocument[];
  payoutAccounts: T.PayoutAccount[];
  portfolio: T.PortfolioItem[];
  circles: T.Circle[];
  circleMembers: T.CircleMember[];
  circlePosts: T.CirclePost[];
  vouches: T.Vouch[];
  reviews: T.Review[];
  follows: T.Follow[];
  posts: T.Post[];
  postLikes: T.PostLike[];
  materials: T.Material[];
  savedItems: T.SavedItem[];
  boards: T.Board[];
  briefs: T.Brief[];
  briefAttachments: T.BriefAttachment[];
  briefMakers: T.BriefMaker[];
  briefQuestions: T.BriefQuestion[];
  quotes: T.Quote[];
  orders: T.Order[];
  stageUpdates: T.StageUpdate[];
  sampleReviews: T.SampleReview[];
  changeRequests: T.ChangeRequest[];
  conversations: T.Conversation[];
  messages: T.Message[];
  inspections: T.Inspection[];
  disputes: T.Dispute[];
  disputeEvents: T.DisputeEvent[];
  managedOrders: T.ManagedOrder[];
  productionManagers: T.ProductionManager[];
  payments: T.Payment[];
  transactions: T.Transaction[];
  payouts: T.Payout[];
  notifications: T.Notification[];
  auditLog: T.AuditEntry[];
  recentViews: T.RecentView[];
  orderNotes: T.OrderNote[];
  waMessages: T.WaMessage[];
  waSessions: T.WaSession[];
}

export interface DB extends Tables {
  version: number;
  settings: BusinessSettings;
  session: { userId?: T.ID; otp?: { phone: string; code: string; expiresAt: string; attempts: number; sentAt: string } };
  counters: { order: number; dispute: number };
}

const KEY = 'threadline.localdb';
export const DB_VERSION = 5;

let db: DB | null = null;
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export async function loadDb(): Promise<DB> {
  if (db) return db;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      if (parsed.version === DB_VERSION) {
        db = { ...parsed, settings: { ...defaultSettings, ...parsed.settings } };
        return db;
      }
    }
  } catch {
    // Corrupt or unavailable storage: fall through to a fresh seed.
  }
  db = buildSeed(new Date());
  await persist();
  return db;
}

export function getDb(): DB {
  if (!db) throw new Error('Local database not loaded yet.');
  return db;
}

async function persist() {
  if (!db) return;
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // Storage full or blocked: data stays in memory for this session.
  }
}

/** Apply a mutation atomically: if `fn` throws, nothing changes. */
export function commit<R>(fn: (d: DB) => R): R {
  const current = getDb();
  const draft: DB = typeof structuredClone === 'function' ? structuredClone(current) : JSON.parse(JSON.stringify(current));
  const result = fn(draft);
  db = draft;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 150);
  listeners.forEach((l) => l());
  return result;
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Wipe local data and reseed the demo (Settings → Developer). */
export async function resetDb() {
  db = buildSeed(new Date());
  await persist();
  listeners.forEach((l) => l());
}

let seq = 0;
export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const nowIso = () => new Date().toISOString();
