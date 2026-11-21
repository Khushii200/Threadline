import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, type ColorRoles } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Tone = 'neutral' | 'primary' | 'secondary' | 'spark' | 'success' | 'warning' | 'error';

const toneRoles: Record<Tone, { bg: keyof ColorRoles; fg: keyof ColorRoles }> = {
  neutral: { bg: 'surfaceContainerHighest', fg: 'onSurfaceVariant' },
  primary: { bg: 'primaryContainer', fg: 'onPrimaryContainer' },
  secondary: { bg: 'secondaryContainer', fg: 'onSecondaryContainer' },
  spark: { bg: 'tertiaryContainer', fg: 'onTertiaryContainer' },
  success: { bg: 'secondaryContainer', fg: 'onSecondaryContainer' },
  warning: { bg: 'surfaceContainerHighest', fg: 'tertiary' },
  error: { bg: 'errorContainer', fg: 'onErrorContainer' },
};

/** Badge: radius 4, uppercase label. Always icon + word, never colour alone. */
export function Badge({ label, icon, tone = 'neutral', filledIcon }: { label: string; icon?: IconName; tone?: Tone; filledIcon?: boolean }) {
  const { colors } = useTheme();
  const t = toneRoles[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.xs, backgroundColor: colors[t.bg] }} accessible accessibilityLabel={label}>
      {icon ? <Icon name={icon} size={14} color={t.fg} filled={filledIcon} /> : null}
      <Text role="labelSmall" color={t.fg} style={{ letterSpacing: 0.4 }}>{label.toUpperCase()}</Text>
    </View>
  );
}

/**
 * Trust chips. The difference between "worked together outside Threadline" and "order-backed"
 * must always be visible (IA rule 2 and 3). Sponsored is always labelled and never mixed into trust.
 */
export type TrustKind = 'network' | 'friends' | 'verified' | 'new' | 'unclaimed' | 'order_backed' | 'outside' | 'sponsored' | 'pending';
const trust: Record<TrustKind, { label: string; icon: IconName; tone: Tone; filled?: boolean }> = {
  network: { label: 'Vouched by people you know', icon: 'group', tone: 'secondary' },
  friends: { label: 'Friend of your circle', icon: 'groups', tone: 'secondary' },
  verified: { label: 'Verified', icon: 'verified', tone: 'primary', filled: true },
  new: { label: 'New', icon: 'bolt', tone: 'spark' },
  pending: { label: 'Verification in progress', icon: 'hourglass_top', tone: 'neutral' },
  unclaimed: { label: 'Not yet on Threadline', icon: 'person_add', tone: 'neutral' },
  order_backed: { label: 'Order-backed', icon: 'task_alt', tone: 'secondary' },
  outside: { label: 'Worked together outside Threadline', icon: 'handshake', tone: 'neutral' },
  sponsored: { label: 'Sponsored', icon: 'campaign', tone: 'neutral' },
};

export function TrustChip({ kind, detail, compact }: { kind: TrustKind; detail?: string; compact?: boolean }) {
  const { colors } = useTheme();
  const t = trust[kind];
  const r = toneRoles[t.tone];
  return (
    <View accessible accessibilityLabel={detail ? `${t.label}: ${detail}` : t.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: compact ? 2 : 4, borderRadius: radius.sm, backgroundColor: colors[r.bg] }}>
      <Icon name={t.icon} size={compact ? 14 : 16} color={r.fg} filled={t.filled} />
      <Text role={compact ? 'labelSmall' : 'labelMedium'} color={r.fg} numberOfLines={1}>{detail ?? t.label}</Text>
    </View>
  );
}

/** Status pill: glyph + word + colour (Design System §12). */
export function StatusPill({ label, icon, tone }: { label: string; icon: IconName; tone: Tone }) {
  return <Badge label={label} icon={icon} tone={tone} filledIcon />;
}

export function Avatar({ name, size = 40, tone }: { name: string; size?: number; tone?: 'primary' | 'secondary' | 'spark' }) {
  const { colors } = useTheme();
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
  const bg = tone === 'secondary' ? colors.secondaryContainer : tone === 'spark' ? colors.tertiaryContainer : colors.primaryContainer;
  const fg = tone === 'secondary' ? colors.onSecondaryContainer : tone === 'spark' ? colors.onTertiaryContainer : colors.onPrimaryContainer;
  return (
    <View accessible accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text role="labelLarge" style={{ color: fg, fontSize: size * 0.38, lineHeight: size * 0.5 }}>{initials}</Text>
    </View>
  );
}

/** Who is on a brief: initials on tinted circles, up to three, then a count. Always paired with words. */
export function AvatarStack({ names, label }: { names: string[]; label: string }) {
  const { colors } = useTheme();
  const shown = names.slice(0, 3);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessible accessibilityLabel={label}>
      <View style={{ flexDirection: 'row' }}>
        {shown.map((n, i) => (
          <View key={n + i} style={{ marginLeft: i ? -8 : 0, borderWidth: 2, borderColor: colors.surface, borderRadius: 18 }}>
            <Avatar name={n} size={28} tone={(['primary', 'secondary', 'spark'] as const)[i % 3]} />
          </View>
        ))}
        {names.length > 3 ? (
          <View style={{ marginLeft: -8, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceContainerHighest, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface }}>
            <Text role="labelSmall">+{names.length - 3}</Text>
          </View>
        ) : null}
      </View>
      <Text role="bodySmall" color="onSurfaceVariant">{label}</Text>
    </View>
  );
}
