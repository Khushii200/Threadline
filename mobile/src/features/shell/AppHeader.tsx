import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { unreadCount } from '@/data/api/notifications';
import { useSession } from '@/data/hooks';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';
import { Avatar, IconButton, Logo, Text } from '@/ui';

/** Tab-level header: title (or wordmark), Messages, Notifications, and the avatar that opens Account. */
export function AppHeader({ title, subtitle, showLogo }: { title?: string; subtitle?: string; showLogo?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { data: session } = useSession();
  const profileId = session?.user.activeProfileId;
  const { data: unread = 0 } = useQuery({ queryKey: ['notifications', 'unread', profileId], queryFn: () => unreadCount(), enabled: !!profileId });
  const name = session?.activeDesigner?.displayName ?? session?.activeMaker?.businessName ?? session?.user.fullName ?? '';
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingLeft: layout.screenMargin, paddingRight: 8, gap: 4, width: '100%', maxWidth: layout.maxContentWidth + 8, alignSelf: 'center' }}>
        <View style={{ flex: 1 }}>
          {showLogo ? <Logo size={22} /> : null}
          {title ? <Text role="titleLarge" numberOfLines={1} accessibilityRole="header">{title}</Text> : null}
          {subtitle ? <Text role="bodySmall" color="onSurfaceVariant" numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        <IconButton icon="chat" label="Messages" onPress={() => router.push('/account/messages')} />
        <IconButton icon="notifications" label="Notifications" badge={unread || undefined} onPress={() => router.push('/account/notifications')} />
        <Pressable accessibilityRole="button" accessibilityLabel={`Account and settings for ${name}`} onPress={() => router.push('/account')} hitSlop={6} style={{ padding: 4 }}>
          <Avatar name={name || 'You'} size={36} tone={session?.activeKind === 'maker' ? 'secondary' : 'primary'} />
        </Pressable>
      </View>
    </View>
  );
}
