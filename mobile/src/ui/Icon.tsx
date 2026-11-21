import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorRoles } from '@/theme/tokens';
import { glyphs, type IconName } from './icons/glyphs';

export type { IconName };

export interface IconProps {
  name: IconName;
  size?: number;
  color?: keyof ColorRoles;
  /** Raw colour, for icons sitting on photography or brand blocks only. */
  tint?: string;
  /** Filled variant — brand rule: only for the active tab and a few status glyphs. */
  filled?: boolean;
}

/** Material Symbols Rounded, 24dp, weight 400. One set, one weight, no exceptions. */
export function Icon({ name, size = 24, color = 'onSurface', tint, filled }: IconProps) {
  const { colors } = useTheme();
  const key = (filled && `${name}_fill` in glyphs ? `${name}_fill` : name) as IconName;
  const d = glyphs[key];
  // Icons are decorative: the control around them carries the label.
  return (
    <View aria-hidden style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 -960 960 960">
        <Path d={d} fill={tint ?? colors[color]} />
      </Svg>
    </View>
  );
}
