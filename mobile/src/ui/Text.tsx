import React from 'react';
import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { typeScale, type ColorRoles, type TypeRole } from '@/theme/tokens';

export interface ThreadTextProps extends Omit<TextProps, 'role'> {
  role?: TypeRole;
  color?: keyof ColorRoles;
  align?: TextStyle['textAlign'];
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
}

const sansWeight = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', semibold: 'DMSans_600SemiBold', bold: 'DMSans_700Bold' } as const;

/**
 * All text goes through this. Roles come from the Typography sheet; Young Serif is only reachable
 * through display/headline/titleLarge roles, so it can never end up in body copy or buttons.
 */
export function Text({ role = 'bodyMedium', color = 'onSurface', align, weight, style, ...rest }: ThreadTextProps) {
  const { colors } = useTheme();
  const base = typeScale[role];
  const isSans = base.fontFamily.startsWith('DMSans');
  return (
    <RNText
      maxFontSizeMultiplier={2}
      {...rest}
      style={[base as TextStyle, { color: colors[color], textAlign: align }, weight && isSans ? { fontFamily: sansWeight[weight] } : null, style]}
    />
  );
}

/** Numbers that get compared: prices, MOQ, quantities, lead times, order IDs. Never wraps. */
export function Mono({ size = 'monoMedium', ...p }: Omit<ThreadTextProps, 'role'> & { size?: 'monoLarge' | 'monoMedium' | 'monoSmall' }) {
  return <Text role={size} numberOfLines={1} {...p} />;
}
