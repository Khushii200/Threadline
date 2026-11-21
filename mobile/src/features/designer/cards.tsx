import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import type { MakerCardVM, MaterialVM, PostVM } from '@/data/api/designer';
import { formatINR } from '@/domain/money';
import type { TrustSummary } from '@/domain/trust';
import type { MakerProfile } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, radius } from '@/theme/tokens';
import { Icon, IconButton, Mono, SectionHeader, Swatch, Text, TrustChip, type TrustKind } from '@/ui';

/** One badge per card: the strongest trust state wins (Design System §09). */
export function primaryTrust(t: TrustSummary, m: MakerProfile): TrustKind {
  if (t.tier === 'network_vouch') return 'network';
  if (t.tier === 'friend_of_circle') return 'friends';
  if (t.verified) return 'verified';
  if (m.verificationStatus === 'unclaimed') return 'unclaimed';
  if (m.verificationStatus === 'pending') return 'pending';
  return 'new';
}

export const priceLabel = (m: MakerProfile) =>
  m.priceMinPaise ? `${formatINR(m.priceMinPaise)}–${formatINR(m.priceMaxPaise).replace('₹', '')}/${m.priceUnit}` : 'Price on request';

/** Full-width maker row for search results and lists. */
export function MakerCard({ vm, onToggleSave, compact }: { vm: MakerCardVM; onToggleSave?: () => void; compact?: boolean }) {
  const { colors } = useTheme();
  const m = vm.maker;
  // The card and its Save button are siblings: a button may not contain another button.
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow }}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${m.businessName}, ${m.crafts.join(', ')}, ${m.city}. ${vm.why}`}
      onPress={() => router.push({ pathname: '/maker/[id]', params: { id: m.id } })}
      style={({ pressed }) => ({ flex: 1, flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: pressed ? colors.surfaceContainer : 'transparent' })}
    >
      <Swatch tone={m.coverTone} seed={m.id} height={compact ? 64 : 88} rounded={radius.md} style={{ width: compact ? 64 : 88 }} showPlaceholderTag={false} label={m.businessName} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text role="titleSmall" numberOfLines={1} style={{ flex: 1 }}>{m.businessName}</Text>
          {m.priceMinPaise ? <Mono size="monoSmall">{formatINR(m.priceMinPaise)}+</Mono> : null}
        </View>
        <Text role="bodySmall" color="onSurfaceVariant" numberOfLines={1}>
          {m.crafts.slice(0, 2).join(', ')} · {m.area ? `${m.area}, ` : ''}{m.city}{m.moq ? ` · MOQ ${m.moq}` : ''}
        </Text>
        <TrustChip kind={primaryTrust(vm.trust, m)} compact />
        {!compact ? <Text role="bodySmall" color="onSurfaceVariant" numberOfLines={1}>{vm.why}{vm.trust.orderBackedCount ? ` · ${vm.trust.orderBackedCount} order-backed` : ''}</Text> : null}
      </View>
    </Pressable>
      {onToggleSave ? (
        <IconButton icon="bookmark" filled={vm.saved} color={vm.saved ? 'primary' : 'onSurfaceVariant'} label={vm.saved ? `Remove ${m.businessName} from My Book` : `Save ${m.businessName} to My Book`} onPress={onToggleSave} size={44} />
      ) : null}
    </View>
  );
}

/** Small tile for horizontal rails on Home. */
export function MakerTile({ vm }: { vm: MakerCardVM }) {
  const { colors } = useTheme();
  const m = vm.maker;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${m.businessName}. ${vm.why}`}
      onPress={() => router.push({ pathname: '/maker/[id]', params: { id: m.id } })}
      style={({ pressed }) => ({ width: 168, gap: 6, padding: 8, borderRadius: radius.lg, backgroundColor: pressed ? colors.surfaceContainer : colors.surfaceContainerLow })}
    >
      <Swatch tone={m.coverTone} seed={m.id} height={96} label={m.businessName} />
      <Text role="titleSmall" numberOfLines={1}>{m.businessName}</Text>
      <Text role="bodySmall" color="onSurfaceVariant" numberOfLines={1}>{m.crafts[0]} · {m.city}</Text>
      <TrustChip kind={primaryTrust(vm.trust, m)} compact />
    </Pressable>
  );
}

export function Rail({ title, action, onAction, children, subtitle }: { title: string; action?: string; onAction?: () => void; children: React.ReactNode; subtitle?: string }) {
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader title={title} subtitle={subtitle} action={action} onAction={onAction} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: layout.screenMargin }} style={{ marginRight: -layout.screenMargin }}>
        {children}
      </ScrollView>
    </View>
  );
}

export function PostCard({ vm, onLike, onSave, onFollow }: { vm: PostVM; onLike: () => void; onSave: () => void; onFollow: () => void }) {
  const { colors } = useTheme();
  const p = vm.post;
  return (
    <View style={{ borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow, overflow: 'hidden' }}>
      <View>
        <Swatch tone={p.tone} seed={p.id} height={200} rounded={0} label={p.title} />
        {p.kind === 'process_video' ? (
          <View style={{ position: 'absolute', top: 10, left: 10, flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: 'rgba(12,29,61,0.7)', borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Icon name="play_circle" size={16} tint="#FEF6EE" />
            <Text role="labelSmall" style={{ color: '#FEF6EE' }}>Process video</Text>
          </View>
        ) : null}
      </View>
      <View style={{ padding: 12, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text role="titleSmall" style={{ flex: 1 }} numberOfLines={2}>{p.title}</Text>
          {p.fromPricePaise ? <Mono size="monoSmall">from {formatINR(p.fromPricePaise)}</Mono> : null}
        </View>
        <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/maker/[id]', params: { id: vm.maker.id } })} hitSlop={6}>
          <Text role="bodySmall" color="primary" style={{ textDecorationLine: 'underline' }}>{vm.maker.businessName} · {vm.maker.city}</Text>
        </Pressable>
        {p.madeWithTags.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {p.madeWithTags.map((t) => (
              <View key={t} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.xs, backgroundColor: colors.surfaceContainerHigh }}>
                <Text role="labelSmall" color="onSurfaceVariant">Made with {t}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -8 }}>
          <IconButton icon="favorite" filled={vm.liked} color={vm.liked ? 'primary' : 'onSurfaceVariant'} label={vm.liked ? 'Unlike' : 'Like'} onPress={onLike} size={44} />
          <Text role="labelMedium" color="onSurfaceVariant">{vm.likes || ''}</Text>
          <IconButton icon="bookmark" filled={vm.saved} color={vm.saved ? 'primary' : 'onSurfaceVariant'} label={vm.saved ? 'Remove from My Book' : 'Save to My Book'} onPress={onSave} size={44} />
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" onPress={onFollow} hitSlop={8} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: colors.outline, backgroundColor: vm.following ? colors.secondaryContainer : 'transparent' }}>
            <Text role="labelMedium" color={vm.following ? 'onSecondaryContainer' : 'primary'}>{vm.following ? 'Following' : `Follow ${vm.maker.businessName.split(' ')[0]}`}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export function MaterialCard({ vm }: { vm: MaterialVM }) {
  const { colors } = useTheme();
  const m = vm.material;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${m.name}, ${m.originCity}`}
      onPress={() => router.push({ pathname: '/material/[id]', params: { id: m.id } })}
      style={({ pressed }) => ({ width: '48%', gap: 6, padding: 8, borderRadius: radius.lg, backgroundColor: pressed ? colors.surfaceContainer : colors.surfaceContainerLow })}
    >
      <Swatch tone={m.tone} seed={m.id} motif="plain" height={96} label={m.name} />
      <Text role="titleSmall" numberOfLines={2}>{m.name}</Text>
      <Text role="bodySmall" color="onSurfaceVariant" numberOfLines={1}>{m.fibre} · {m.originCity}</Text>
      <Mono size="monoSmall">{formatINR(m.priceMinPaise)}–{formatINR(m.priceMaxPaise).replace('₹', '')}/{m.priceUnit}</Mono>
      {vm.saved ? <Text role="labelSmall" color="primary">Saved</Text> : null}
    </Pressable>
  );
}
