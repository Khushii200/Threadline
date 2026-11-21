import React from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { poseXml, type Pose } from './mascot/poses';
import { Text } from './Text';

export type { Pose };

/**
 * The Threadline peacock (Brand Guidelines §02–§07).
 * - Pick the pose by what just happened to the user, never by which looks nicest.
 * - Only in empty, waiting and success moments. Never on quotes, deposits, payments or contracts.
 * - At most one per screen. Below 64px tall, crop to the head.
 * - On dark surfaces it sits on a Feather Cream disc so the navy body does not vanish.
 * - Scale it, never recolour or redraw it.
 */
export function Mascot({ pose, height = 140, label }: { pose: Pose; height?: number; label?: string }) {
  const { scheme, colors } = useTheme();
  const usePose: Pose = height < 64 ? 'head' : pose;
  const p = poseXml[usePose];
  const width = Math.round((p.w / p.h) * height);
  const art = <SvgXml xml={p.xml} width={width} height={height} />;
  const a11y = label ?? `Threadline peacock, ${usePose} pose`;
  if (scheme === 'dark') {
    const disc = Math.max(width, height) * 1.18;
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={a11y} style={{ width: disc, height: disc, borderRadius: disc / 2, backgroundColor: colors.mascotDisc, alignItems: 'center', justifyContent: 'center' }}>
        {art}
      </View>
    );
  }
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={a11y}>
      {art}
    </View>
  );
}

/** Interim lockup: Young Serif wordmark + the peacock head (Brand §08). Swap when the final logo lands. */
export function Logo({ size = 28, onDark = false, showHead = true }: { size?: number; onDark?: boolean; showHead?: boolean }) {
  const head = poseXml.head;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.3 }} accessible accessibilityRole="header" accessibilityLabel="Threadline">
      {showHead ? <SvgXml xml={head.xml} width={size * 1.15} height={size * 1.15} /> : null}
      <Text role="titleLarge" color={onDark ? 'inverseOnSurface' : 'primary'} style={{ fontSize: size, lineHeight: size * 1.2 }}>
        Threadline
      </Text>
    </View>
  );
}
