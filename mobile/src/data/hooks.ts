import { MutationCache, QueryCache, QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { subscribe } from './local/store';
import { getSession } from './api/auth';
import { AppError } from './api/core';

/**
 * If any request finds the session has ended (signed out elsewhere, data reset, expiry), mark the
 * app signed-out so the route guards send the person to the welcome screen instead of an error.
 */
const onAuthError = (e: unknown) => {
  if (e instanceof AppError && e.code === 'unauthenticated') {
    queryClient.setQueryData(['session'], null);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' });
  }
};

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onAuthError }),
  mutationCache: new MutationCache({ onError: onAuthError }),
  defaultOptions: {
    queries: { staleTime: 30_000, retry: (n, e) => !(e instanceof AppError) && n < 2, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});

/** Local mode: any committed write refreshes active queries (Supabase mode will use Realtime). */
export function useStoreSync() {
  const qc = useQueryClient();
  useEffect(() => {
    const unsubscribe = subscribe(() => { qc.invalidateQueries(); });
    return () => { unsubscribe(); };
  }, [qc]);
}

export const keys = {
  session: ['session'] as const,
};

/**
 * After sign-out or a data reset: mark the session as signed-out immediately (so the app never
 * shows a loading flash) and drop every other cached query belonging to the previous person.
 */
export function resetAfterSignOut(qc: QueryClient) {
  qc.setQueryData(keys.session, null);
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== keys.session[0] });
}

export function useSession() {
  return useQuery({ queryKey: keys.session, queryFn: getSession });
}

/** Mutation helper: maps errors to a user-facing message. */
export function useAction<TArgs, TResult>(fn: (a: TArgs) => Promise<TResult>) {
  return useMutation({ mutationFn: fn });
}

export function errorMessage(e: unknown): string {
  if (e instanceof AppError) return e.message;
  if (e && typeof e === 'object' && 'issues' in e) {
    const issues = (e as { issues: { message: string }[] }).issues;
    return issues[0]?.message ?? 'Check the highlighted fields.';
  }
  return 'Something went wrong on our side. Your data is safe. Try again.';
}
