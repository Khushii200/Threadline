import React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/**
 * Navigation bar (Design System §10). Five destinations max.
 * Active tab: teal-tint indicator pill, filled icon, bold label — never colour alone.
 * Mode stripe: designer mode is the navy bar, maker mode the teal bar, so you always know which
 * profile you are acting as.
 */
export interface TabSpec { name: string; label: string; icon: IconName; badge?: number }

export function makeTabBar(tabs: TabSpec[], mode: 'designer' | 'maker') {
  // Typed against expo-router's own tab bar props, so an API change fails typecheck, not at runtime.
  return function ThreadTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const visible = state.routes.filter((r) => tabs.some((t) => t.name === r.name));
    return (
      <View style={{ backgroundColor: colors.surfaceContainer, paddingBottom: Math.max(insets.bottom, 8), borderTopWidth: 3, borderTopColor: mode === 'designer' ? colors.primary : colors.secondary }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          {visible.map((route) => {
            const tab = tabs.find((t) => t.name === route.name)!;
            const focused = state.routes[state.index]?.key === route.key;
            const onPress = () => {
              const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !e.defaultPrevented) navigateToTab(route.key);
            };
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={tab.badge ? `${tab.label}, ${tab.badge} new` : tab.label}
                onPress={onPress}
                style={{ flex: 1, alignItems: 'center', paddingTop: 10, paddingBottom: 4, gap: 4, minHeight: 64 }}
              >
                <View style={{ width: 64, height: 32, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.secondaryContainer : 'transparent' }}>
                  <Icon name={tab.icon} filled={focused} color={focused ? 'onSecondaryContainer' : 'onSurfaceVariant'} />
                  {tab.badge ? (
                    <View style={{ position: 'absolute', top: 2, right: 14, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, backgroundColor: colors.tertiaryContainer, alignItems: 'center', justifyContent: 'center' }}>
                      <Text role="labelSmall" style={{ fontSize: 10, lineHeight: 14 }} color="onTertiaryContainer">{tab.badge > 9 ? '9+' : tab.badge}</Text>
                    </View>
                  ) : null}
                </View>
                <Text role="labelMedium" weight={focused ? 'bold' : 'medium'} color={focused ? 'onSurface' : 'onSurfaceVariant'} numberOfLines={1}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  };
}
