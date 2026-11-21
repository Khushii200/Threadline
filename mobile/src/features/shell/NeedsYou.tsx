import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listNotifications, markRead } from '@/data/api/notifications';
import { openLink } from '@/lib/deeplink';
import { useAction, useSession } from '@/data/hooks';
import { relativeTime } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Badge, ErrorState, Icon, SectionHeader, SkeletonCard, Text } from '@/ui';
import { Pressable } from 'react-native';

/** "Needs you first": anything waiting on this person sits at the top with a marigold tag (States sheet). */
export function NeedsYou() {
  const { colors } = useTheme();
  const { data: session } = useSession();
  const q = useQuery({ queryKey: ['notifications', 'action', session?.user.activeProfileId], queryFn: () => listNotifications('action') });
  const read = useAction(markRead);
  if (q.isLoading) return <SkeletonCard lines={2} />;
  if (q.isError) return <ErrorState title="We could not load what needs you" onRetry={() => q.refetch()} />;
  const items = (q.data ?? []).filter((n) => !n.readAt).slice(0, 3);
  if (!items.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader title="Needs you" action="All notifications" onAction={() => router.push('/account/notifications')} />
      {items.map((n) => (
        <Pressable
          key={n.id}
          accessibilityRole="button"
          accessibilityLabel={`${n.title}. ${n.body}`}
          onPress={() => { read.mutate(n.id); openLink(n.deepLink); }}
          style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: pressed ? colors.surfaceContainer : colors.surfaceContainerLow, borderLeftWidth: 4, borderLeftColor: colors.tertiaryContainer })}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Badge label="Your turn" icon="schedule" tone="spark" filledIcon />
            <Text role="titleSmall">{n.title}</Text>
            <Text role="bodySmall" color="onSurfaceVariant" numberOfLines={2}>{n.body}</Text>
            <Text role="labelSmall" color="outline">{relativeTime(n.createdAt)}</Text>
          </View>
          <Icon name="chevron_right" color="onSurfaceVariant" />
        </Pressable>
      ))}
    </View>
  );
}
