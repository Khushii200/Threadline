/**
 * Backend selection. When EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set the
 * app is meant to run against Supabase (adapter: Phase 6 — see docs/STATUS.md). Until then the
 * app runs entirely on the local development backend, and says so with a persistent ribbon.
 */
export const supabaseConfig = {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
};

export const backendMode: 'local' | 'supabase' = 'local';

/** Google sign-in needs OAuth client IDs. Hidden in the UI until configured. */
export const googleConfigured = Boolean(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID);

/** Test OTP for local development. Shown on screen whenever it is in use. */
export const DEV_OTP = '123456';

/** Simulated network latency so loading states are real and visible in local mode. */
export const LOCAL_LATENCY_MS = 160;
