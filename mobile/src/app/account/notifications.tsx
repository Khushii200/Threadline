import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { listNotifications, markAllRead, markRead } from '@/data/api/notifications';
import { errorMessage, useAction, useSession } from '@/data/hooks';
import { canOpen, openLink } from '@/lib/deeplink';
import { relativeTime } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Badge, Button, EmptyState, ErrorState, Icon, Screen, Segmented, SkeletonCard, Text, TopBar, useToast } from '@/ui';

export default function Notifications() {
  const { colors } = useTheme();
  const toast = useToast();
  const { data: s } = useSession();
  const [filter, setFilter] = useState<'action' | 'all'>('action');
  const q = useQuery({ queryKey: ['notifications', filter, s?.user.activeProfileId], queryFn: () => listNotifications(filter) });
  const readOne = useAction(markRead);
  const readAll = useAction(markAllRead);
  const unread = (q.data ?? []).filter((n) => !n.readAt).length;

  return (
    <Screen
      name="notifications"
      header={<TopBar title="Notifications" actions={unread ? <Button label="Mark all read" variant="text" size="sm" onPress={() => readAll.mutate(undefined, { onSuccess: () => toast.show('All caught up') })} /> : undefined} />}
      onRefresh={() => q.refetch()}
      refreshing={q.isRefetching}
    >
      <Segmented value={filter} onChange={setFilter} options={[{ key: 'action', label: 'Needs you' }, { key: 'all', label: 'All' }]} />
      {q.isLoading ? (
        <><SkeletonCard /><SkeletonCard /></>
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState pose="cool" title="You are all caught up" body={filter === 'action' ? 'Nothing is waiting on you right now. We will tell you when a maker quotes, a sample is ready or money moves.' : 'Updates about briefs, orders and money will appear here.'} />
      ) : (
        q.data.map((n) => (
          <Pressable
            key={n.id}
            accessibilityRole="button"
            accessibilityLabel={`${n.readAt ? '' : 'Unread. '}${n.title}. ${n.body}`}
            onPress={() => { if (!n.readAt) readOne.mutate(n.id, { onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) }); if (canOpen(n.deepLink)) openLink(n.deepLink); }}
            style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: n.readAt ? 'transparent' : colors.surfaceContainerLow, borderWidth: n.readAt ? 1 : 0, borderColor: colors.outlineVariant }}
          >
            <Icon name={n.needsAction ? 'schedule' : 'notifications'} color={n.needsAction ? 'tertiary' : 'onSurfaceVariant'} filled={!n.readAt} />
            <View style={{ flex: 1, gap: 4 }}>
              {n.needsAction && !n.readAt ? <Badge label="Needs you" tone="spark" /> : null}
              <Text role="titleSmall">{n.title}</Text>
              <Text role="bodySmall" color="onSurfaceVariant">{n.body}</Text>
              <Text role="labelSmall" color="outline">{relativeTime(n.createdAt)}{n.readAt ? ' · read' : ''}</Text>
            </View>
          </Pressable>
        ))
      )}
      <Text role="bodySmall" color="onSurfaceVariant" align="center">Messages about money and deadlines cannot be turned off. Money is never moved from a notification button.</Text>
    </Screen>
  );
}
