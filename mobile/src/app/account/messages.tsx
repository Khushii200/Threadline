import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listConversations } from '@/data/api/messages';
import { useSession } from '@/data/hooks';
import { relativeTime } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Avatar, Badge, EmptyState, ErrorState, Screen, SkeletonCard, Text, TopBar } from '@/ui';

export default function Messages() {
  const { colors } = useTheme();
  const { data: s } = useSession();
  const q = useQuery({ queryKey: ['conversations', s?.user.activeProfileId], queryFn: listConversations });
  return (
    <Screen name="messages" header={<TopBar title="Messages" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Text role="bodySmall" color="onSurfaceVariant">Ask a maker anything before you book. Once an order starts, its conversation lives in the Order Thread so the record stays in one place.</Text>
      {q.isLoading ? <SkeletonCard /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data!.length ? (
        <EmptyState pose="shopping" title="No conversations yet" body="Open a maker’s page and tap “Ask a question”. Phone numbers stay hidden until you book." action={s?.activeKind === 'designer' ? 'Find makers' : undefined} onAction={() => router.push('/(designer)/discover')} />
      ) : q.data!.map((c) => (
        <Pressable key={c.conversation.id} accessibilityRole="button" accessibilityLabel={`${c.otherName}${c.unread ? `, ${c.unread} unread` : ''}`} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.conversation.id } })}
          style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: pressed ? colors.surfaceContainer : c.unread ? colors.surfaceContainerLow : 'transparent' })}>
          <Avatar name={c.otherName} tone={s?.activeKind === 'designer' ? 'secondary' : 'primary'} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Text role="titleSmall" style={{ flex: 1 }} numberOfLines={1}>{c.otherName}</Text>
              {c.last ? <Text role="labelSmall" color="outline">{relativeTime(c.last.createdAt)}</Text> : null}
            </View>
            {c.orderCode ? <Badge label={`Order ${c.orderCode}`} tone="primary" /> : null}
            <Text role="bodySmall" color="onSurfaceVariant" numberOfLines={1} weight={c.unread ? 'semibold' : undefined}>{c.last?.body ?? 'No messages yet'}</Text>
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}
