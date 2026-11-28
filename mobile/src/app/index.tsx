import React from 'react';
import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { useSession } from '@/data/hooks';
import { useTheme } from '@/theme/ThemeProvider';
import { ErrorState, Mascot, Text } from '@/ui';

/** Entry gate: sends each person to the experience their active profile allows. */
export default function Index() {
  const { colors } = useTheme();
  const { data: session, isLoading, isError, refetch } = useSession();

  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: colors.surface }}>
        <Mascot pose="main" height={180} />
        <Text role="titleLarge">Threadline</Text>
      </View>
    );
  }
  if (isError) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: colors.surface }}>
        <ErrorState title="We could not open Threadline" onRetry={() => refetch()} />
      </View>
    );
  }
  if (!session) return <Redirect href="/welcome" />;
  if (session.activeKind === 'designer') return <Redirect href={session.user.onboardedAt ? '/(designer)/home' : '/onboarding'} />;
  if (session.activeKind === 'maker' || (!session.activeKind && !session.isOps && session.user.joinIntent === 'maker')) return <Redirect href="/wa" />;
  if (session.isOps) return <Redirect href="/ops" />;
  return <Redirect href="/role" />;
}
