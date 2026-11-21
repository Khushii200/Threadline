import React, { createContext, useContext, useEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, View, type PressableProps, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, touch } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/**
 * Five styles, three sizes (Design System §07).
 *  filled  — Peacock Navy. One per view.
 *  spark   — Marigold. The single most important action on a screen (also counts as the one primary).
 *  tonal   — Navy tint. Secondary actions.
 *  outlined, text — tertiary.
 *  danger  — Sindoor. Destructive only.
 * Sizes: lg 52 (full width; sends, pays, approves) · md 44 (default) · sm 32 (filters and chrome only).
 * "Small buttons never commit": a committing button cannot be size sm — enforced by the types.
 */
export type ButtonVariant = 'filled' | 'spark' | 'tonal' | 'outlined' | 'text' | 'danger';
type Base = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  icon?: IconName;
  trailingIcon?: IconName;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
  /** Spoken label when the visible one is not enough, e.g. "Shortlist Jaipur Block Print". */
  a11yLabel?: string;
};
export type ButtonProps = (Base & { commits: true; size?: 'md' | 'lg' }) | (Base & { commits?: false; size?: 'sm' | 'md' | 'lg' });

/** Counts primary (filled/spark) buttons per screen so we can warn in development. */
const PrimaryCounter = createContext<{ add: () => () => void } | null>(null);
export function PrimaryBudget({ children, name }: { children: React.ReactNode; name: string }) {
  const count = useRef(0);
  const value = useRef({
    add: () => {
      count.current += 1;
      if (__DEV__ && count.current > 1) console.warn(`[design-system] ${name}: more than one filled/marigold button is visible. Rule: one primary per view.`);
      return () => { count.current -= 1; };
    },
  }).current;
  return <PrimaryCounter.Provider value={value}>{children}</PrimaryCounter.Provider>;
}

export function Button(props: ButtonProps) {
  const { label, variant = 'filled', size = 'md', icon, trailingIcon, loading, disabled, fullWidth, style, a11yLabel, commits, onPress, ...rest } = props;
  const { colors } = useTheme();
  const counter = useContext(PrimaryCounter);
  useEffect(() => (variant === 'filled' || variant === 'spark') && counter ? counter.add() : undefined, [variant, counter]);

  const h = size === 'lg' ? touch.commit : size === 'md' ? touch.medium : touch.small;
  const palette = {
    filled: { bg: colors.primary, fg: colors.onPrimary, border: 'transparent' },
    spark: { bg: colors.tertiaryContainer, fg: colors.onTertiaryContainer, border: 'transparent' },
    tonal: { bg: colors.primaryContainer, fg: colors.onPrimaryContainer, border: 'transparent' },
    outlined: { bg: 'transparent', fg: colors.primary, border: colors.outline },
    text: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
    danger: { bg: colors.error, fg: colors.onError, border: 'transparent' },
  }[variant];
  const pressable = variant === 'filled' || variant === 'spark';
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      hitSlop={size === 'sm' ? 8 : 0}
      onPress={(e) => {
        if (commits) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
        onPress?.(e);
      }}
      style={({ pressed }) => [
        {
          minHeight: h,
          paddingHorizontal: size === 'sm' ? 12 : 20,
          borderRadius: radius.full,
          backgroundColor: palette.bg,
          borderWidth: variant === 'outlined' ? 1 : 0,
          borderColor: palette.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          alignSelf: fullWidth || size === 'lg' ? 'stretch' : 'flex-start',
          opacity: isDisabled ? 0.38 : 1,
          transform: [{ translateY: pressable && pressed && !isDisabled ? 3 : 0 }],
        },
        // e-press: hard, unblurred shadow under primary and marigold actions; collapses on press.
        pressable && !pressed && !isDisabled
          ? { shadowColor: colors.inverseSurface, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 3 }, elevation: 0 }
          : null,
        variant === 'text' && pressed ? { backgroundColor: colors.primaryContainer } : null,
        variant === 'outlined' && pressed ? { backgroundColor: colors.surfaceContainer } : null,
        style,
      ]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={palette.fg} size="small" /> : icon ? <Icon name={icon} size={size === 'sm' ? 18 : 20} tint={palette.fg} /> : null}
      <Text role="labelLarge" style={{ color: palette.fg, fontSize: size === 'sm' ? 13 : 14 }} numberOfLines={1}>
        {label}
      </Text>
      {trailingIcon && !loading ? <Icon name={trailingIcon} size={18} tint={palette.fg} /> : null}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color = 'onSurface', badge, filled, size = 48, disabled }: {
  icon: IconName; label: string; onPress?: () => void; color?: 'onSurface' | 'onSurfaceVariant' | 'primary' | 'inverseOnSurface' | 'onPrimary'; badge?: number | boolean; filled?: boolean; size?: number; disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${typeof badge === 'number' ? `${badge} new` : 'new'}` : label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.surfaceContainerHigh : 'transparent', opacity: disabled ? 0.38 : 1 })}
    >
      <Icon name={icon} color={color} filled={filled} />
      {badge ? (
        <View style={{ position: 'absolute', top: 8, right: 8, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: colors.tertiaryContainer, alignItems: 'center', justifyContent: 'center' }}>
          {typeof badge === 'number' ? <Text role="labelSmall" style={{ fontSize: 10, lineHeight: 14, color: colors.onTertiaryContainer }}>{badge > 9 ? '9+' : badge}</Text> : null}
        </View>
      ) : null}
    </Pressable>
  );
}
