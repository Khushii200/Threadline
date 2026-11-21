import React, { useMemo } from 'react';
import { View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';
import { radius } from '@/theme/tokens';
import { Text } from './Text';

/**
 * Image well. Shows real photography when `uri` exists; until makers upload their own work it
 * draws a textile swatch (block-print buti, stripe, check or bandhani dots) in the fabric's colour,
 * labelled as a placeholder so it is never mistaken for a maker's real photo.
 * "Photos carry the colour" — the card around it stays neutral.
 */
export type SwatchMotif = 'buti' | 'stripe' | 'check' | 'dots' | 'plain';

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  const r = c((n >> 16) & 255), g = c((n >> 8) & 255), b = c(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

const isLight = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 160;
};

export function Swatch({ tone = '#E9DCC0', seed = 'x', motif, height = 120, rounded = radius.md, label, showPlaceholderTag = true, style }: {
  tone?: string; seed?: string; motif?: SwatchMotif; height?: number | `${number}%`; rounded?: number; label?: string; showPlaceholderTag?: boolean; style?: ViewStyle;
}) {
  const h = hash(seed);
  const m: SwatchMotif = motif ?? (['buti', 'stripe', 'check', 'dots', 'buti'] as const)[h % 5];
  const ink = isLight(tone) ? shade(tone, -0.35) : shade(tone, 0.45);
  const ink2 = isLight(tone) ? shade(tone, -0.18) : shade(tone, 0.22);
  const pid = useMemo(() => `p${h}${m}`, [h, m]);
  const size = 18 + (h % 4) * 4;

  return (
    <View style={[{ height, borderRadius: rounded, overflow: 'hidden', backgroundColor: tone }, style]} accessible accessibilityRole="image" accessibilityLabel={label ? `${label}, placeholder image` : 'Placeholder fabric image'}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={pid} patternUnits="userSpaceOnUse" width={size * 2} height={size * 2}>
            {m === 'buti' && (
              <>
                <Path d={`M${size} ${size * 0.45} q ${size * 0.22} ${size * 0.3} 0 ${size * 0.55} q ${-size * 0.22} ${-size * 0.25} 0 ${-size * 0.55}Z`} fill={ink} />
                <Circle cx={size} cy={size * 1.15} r={size * 0.08} fill={ink2} />
                <Circle cx={0} cy={0} r={size * 0.1} fill={ink2} />
                <Circle cx={size * 2} cy={size * 2} r={size * 0.1} fill={ink2} />
              </>
            )}
            {m === 'stripe' && <Rect x={0} y={0} width={size * 0.5} height={size * 2} fill={ink} opacity={0.7} />}
            {m === 'check' && (
              <>
                <Rect x={0} y={0} width={size * 2} height={size * 0.35} fill={ink} opacity={0.55} />
                <Rect x={0} y={0} width={size * 0.35} height={size * 2} fill={ink} opacity={0.55} />
              </>
            )}
            {m === 'dots' && (
              <>
                <Circle cx={size * 0.5} cy={size * 0.5} r={size * 0.12} fill={ink} />
                <Circle cx={size * 1.5} cy={size * 1.5} r={size * 0.12} fill={ink} />
                <Circle cx={size * 1.5} cy={size * 0.5} r={size * 0.06} fill={ink2} />
              </>
            )}
          </Pattern>
        </Defs>
        {m !== 'plain' && <Rect width="100%" height="100%" fill={`url(#${pid})`} />}
      </Svg>
      {showPlaceholderTag && (
        <View style={{ position: 'absolute', right: 6, bottom: 6, backgroundColor: 'rgba(12,29,61,0.55)', borderRadius: radius.xs, paddingHorizontal: 5, paddingVertical: 1 }}>
          <Text role="labelSmall" style={{ color: '#FEF6EE', fontSize: 9, lineHeight: 12 }}>Demo image</Text>
        </View>
      )}
    </View>
  );
}
