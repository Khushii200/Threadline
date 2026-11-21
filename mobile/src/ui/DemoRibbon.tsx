import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { backendMode } from '@/data/backend';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon } from './Icon';
import { Text } from './Text';

/**
 * Always-visible label while running on the local development backend: demo people, test
 * payments, no real money. Tapping opens the developer menu (demo switcher, gallery, reset).
 */
export function DemoRibbon() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  if (backendMode !== 'local') return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Local demo data. Test payments only. Open developer menu."
      onPress={() => router.push('/dev')}
      style={{ paddingTop: insets.top, backgroundColor: colors.inverseSurface }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 3 }}>
        <Icon name="construction" size={12} tint={colors.inverseOnSurface} />
        <Text role="labelSmall" style={{ color: colors.inverseOnSurface }}>Local demo data · test payments only · no real money moves</Text>
      </View>
    </Pressable>
  );
}
