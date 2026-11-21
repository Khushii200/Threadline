import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, View, type ScrollViewProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, radius } from '@/theme/tokens';
import { IconButton, PrimaryBudget } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/**
 * Screen frame: paper background, 16 margin, content capped at 640 wide so tablets and web stay
 * readable. `footer` pins a committing action above the home indicator.
 */
export function Screen({ children, scroll = true, footer, header, padded = true, onRefresh, refreshing, name = 'screen', contentStyle, keyboard = true, ...rest }: {
  children: React.ReactNode; scroll?: boolean; footer?: React.ReactNode; header?: React.ReactNode; padded?: boolean; onRefresh?: () => void; refreshing?: boolean; name?: string; contentStyle?: ViewStyle; keyboard?: boolean;
} & Omit<ScrollViewProps, 'children'>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const inner = (
    <View style={[{ width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', paddingHorizontal: padded ? layout.screenMargin : 0, gap: 16, paddingBottom: 24 }, contentStyle]}>{children}</View>
  );
  const body = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: 8, flexGrow: 1 }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} /> : undefined}
      {...rest}
    >
      {inner}
    </ScrollView>
  ) : (
    <View style={{ flex: 1, paddingTop: 8 }}>{inner}</View>
  );
  const content = (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      {header}
      {body}
      {footer ? (
        <View style={{ paddingHorizontal: layout.screenMargin, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12), backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.outlineVariant }}>
          <View style={{ width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', gap: 8 }}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
  return (
    <PrimaryBudget name={name}>
      {keyboard ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>{content}</KeyboardAvoidingView>
      ) : content}
    </PrimaryBudget>
  );
}

/** Top bar: back, a title that names the thing (not the screen), and one overflow action. */
export function TopBar({ title, subtitle, back = true, onBack, actions, large }: { title?: string; subtitle?: string; back?: boolean; onBack?: () => void; actions?: React.ReactNode; large?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: colors.surface }}>
      <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, gap: 4, width: '100%', maxWidth: layout.maxContentWidth + 8, alignSelf: 'center' }}>
        {back ? <IconButton icon="arrow_back" label="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} /> : <View style={{ width: 12 }} />}
        <View style={{ flex: 1 }}>
          {title && !large ? <Text role="titleMedium" numberOfLines={1}>{title}</Text> : null}
          {subtitle && !large ? <Text role="bodySmall" color="onSurfaceVariant" numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        {actions ? <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 4 }}>{actions}</View> : null}
      </View>
      {large && title ? (
        <View style={{ paddingHorizontal: layout.screenMargin, paddingBottom: 8, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' }}>
          <Text role="headlineSmall" accessibilityRole="header">{title}</Text>
          {subtitle ? <Text role="bodyMedium" color="onSurfaceVariant">{subtitle}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

export function SectionHeader({ title, action, onAction, subtitle }: { title: string; action?: string; onAction?: () => void; subtitle?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8 }}>
      <View style={{ flex: 1 }}>
        <Text role="titleMedium" accessibilityRole="header">{title}</Text>
        {subtitle ? <Text role="bodySmall" color="onSurfaceVariant">{subtitle}</Text> : null}
      </View>
      {action ? (
        <Pressable accessibilityRole="link" onPress={onAction} hitSlop={12} style={{ minHeight: 32, justifyContent: 'center' }}>
          <Text role="labelLarge" color="primary" style={{ textDecorationLine: 'underline' }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Card: radius 16, Feather Cream container, separated by tone rather than heavy shadow. */
export function Card({ children, onPress, style, tone = 'surfaceContainerLow', padded = true, a11yLabel, outlined }: {
  children: React.ReactNode; onPress?: () => void; style?: ViewStyle; tone?: 'surfaceContainerLowest' | 'surfaceContainerLow' | 'surfaceContainer' | 'surfaceContainerHigh' | 'primary' | 'primaryContainer' | 'secondaryContainer' | 'errorContainer' | 'inverseSurface'; padded?: boolean; a11yLabel?: string; outlined?: boolean;
}) {
  const { colors } = useTheme();
  const base: ViewStyle = { borderRadius: radius.lg, backgroundColor: colors[tone], padding: padded ? 16 : 0, gap: 8, borderWidth: outlined ? 1 : 0, borderColor: colors.outlineVariant, overflow: 'hidden' };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11yLabel} onPress={onPress} style={({ pressed }) => [base, { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] }, style]}>
      {children}
    </Pressable>
  );
}

export function ListRow({ title, subtitle, icon, trailing, onPress, chevron = !!onPress, danger, meta }: { title: string; subtitle?: string; icon?: IconName; trailing?: React.ReactNode; onPress?: () => void; chevron?: boolean; danger?: boolean; meta?: string }) {
  const { colors } = useTheme();
  const body = (
    <>
      {icon ? <Icon name={icon} color={danger ? 'error' : 'onSurfaceVariant'} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text role="bodyLarge" color={danger ? 'error' : 'onSurface'}>{title}</Text>
        {subtitle ? <Text role="bodySmall" color="onSurfaceVariant">{subtitle}</Text> : null}
      </View>
      {meta ? <Text role="bodySmall" color="onSurfaceVariant">{meta}</Text> : null}
      {trailing}
      {chevron ? <Icon name="chevron_right" color="onSurfaceVariant" /> : null}
    </>
  );
  const style = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 16, minHeight: 56, paddingVertical: 8 };
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [style, { backgroundColor: pressed ? colors.surfaceContainer : 'transparent', marginHorizontal: -8, paddingHorizontal: 8, borderRadius: radius.sm }]}>
      {body}
    </Pressable>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: 1, backgroundColor: colors.outlineVariant, marginLeft: inset }} />;
}

export function Row({ children, gap = 8, style, wrap }: { children: React.ReactNode; gap?: number; style?: ViewStyle; wrap?: boolean }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap, flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}>{children}</View>;
}

export function Stack({ children, gap = 8, style }: { children: React.ReactNode; gap?: number; style?: ViewStyle }) {
  return <View style={[{ gap }, style]}>{children}</View>;
}

/** Key/value line for summaries; values in mono when numeric, prices right-aligned and never wrapping. */
export function KeyValue({ k, v, mono, strong, helper }: { k: string; v: string; mono?: boolean; strong?: boolean; helper?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 28 }}>
      <View style={{ flex: 1 }}>
        <Text role={strong ? 'titleSmall' : 'bodyMedium'} color={strong ? 'onSurface' : 'onSurfaceVariant'}>{k}</Text>
        {helper ? <Text role="bodySmall" color="onSurfaceVariant">{helper}</Text> : null}
      </View>
      <Text role={mono ? (strong ? 'monoLarge' : 'monoMedium') : strong ? 'titleSmall' : 'bodyMedium'} numberOfLines={1} style={{ textAlign: 'right' }}>{v}</Text>
    </View>
  );
}
