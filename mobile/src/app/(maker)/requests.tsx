import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listRequests, type RequestTab } from '@/data/api/maker';
import { formatINR } from '@/domain/money';
import { ordinal } from '@/domain/quotes';
import { AppHeader } from '@/features/shell/AppHeader';
import { formatDate, relativeTime } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Badge, Chip, EmptyState, ErrorState, Icon, Mono, Screen, SkeletonCard, Text } from '@/ui';

const TABS: { key: RequestTab; label: string }[] = [{ key: 'new', label: 'New' }, { key: 'asked', label: 'Asked' }, { key: 'quoted', label: 'Quoted' }, { key: 'won', label: 'Won' }, { key: 'lost', label: 'Not chosen' }];

/** Requests matched to your craft, minimum and free capacity. Declines are never shown to designers. */
export default function Requests() {
  const { colors } = useTheme();
  const [tab, setTab] = useState<RequestTab>('new');
  const q = useQuery({ queryKey: ['requests'], queryFn: listRequests });
  const list = (q.data ?? []).filter((r) => r.tab === tab);
  return (
    <Screen name="requests" header={<AppHeader title="Requests" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TABS.map((t) => <Chip key={t.key} label={t.label} count={(q.data ?? []).filter((r) => r.tab === t.key).length} selected={tab === t.key} onPress={() => setTab(t.key)} />)}
      </View>
      {q.isLoading ? <><SkeletonCard /><SkeletonCard /></> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !list.length ? (
        <EmptyState pose={tab === 'new' ? 'working' : null} compact={tab !== 'new'} title={{ new: 'No new requests', asked: 'No open questions', quoted: 'No quotes waiting', won: 'No won orders yet', lost: 'Nothing here' }[tab]}
          body={tab === 'new' ? 'Requests reach you when a brief fits your craft, minimum and free capacity. Posting your work helps designers find you.' : 'Requests move here as you work on them.'}
          action={tab === 'new' ? 'Post your work' : undefined} onAction={() => router.push('/(maker)/profile')} />
      ) : list.map((r) => (
        <Pressable key={r.brief.id} accessibilityRole="button" accessibilityLabel={`${r.brief.title}, ${r.brief.quantity} pieces, from ${r.designer.name}`}
          onPress={() => router.push({ pathname: '/request/[id]', params: { id: r.brief.id } })}
          style={({ pressed }) => ({ gap: 6, padding: 14, borderRadius: radius.lg, backgroundColor: pressed ? colors.surfaceContainer : colors.surfaceContainerLow, borderLeftWidth: r.tab === 'new' && r.bm.status === 'sent' ? 4 : 0, borderLeftColor: colors.tertiaryContainer })}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text role="titleSmall" style={{ flex: 1 }} numberOfLines={1}>{r.brief.title}</Text>
            {r.brief.parentOrderId ? <Badge label="Reorder" icon="restart_alt" tone="secondary" /> : r.tab === 'new' && r.bm.status === 'sent' ? <Badge label="New" icon="bolt" tone="spark" /> : null}
          </View>
          <Text role="bodySmall" color="onSurfaceVariant">{r.designer.name}{r.designer.detail ? `, ${r.designer.detail}` : ''} · {relativeTime(r.bm.sentAt ?? r.brief.createdAt)}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Mono size="monoSmall">{r.brief.quantity} pcs</Mono>
            {r.brief.targetPricePaise ? <Mono size="monoSmall">Budget {formatINR(r.brief.targetPricePaise)}/pc</Mono> : null}
            {r.brief.deadline ? <Mono size="monoSmall">By {formatDate(r.brief.deadline, false)}</Mono> : null}
            <Text role="bodySmall" color="onSurfaceVariant">{r.brief.fabricSupply === 'designer' ? 'Fabric supplied' : 'You source fabric'}</Text>
          </View>
          {r.myQuote ? <Text role="bodySmall">You quoted <Mono size="monoSmall">{formatINR(r.myQuote.landedPerPiecePaise)}/pc</Mono> landed · valid to {formatDate(r.myQuote.validUntil, false)}</Text> : null}
          {r.position ? <Text role="bodySmall" color="onSurfaceVariant">Not chosen. Your quote was {ordinal(r.position.rank)} lowest of {r.position.of}.</Text> : null}
          {r.order ? <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="check_circle" size={16} color="secondary" filled /><Text role="bodySmall">Booked · {r.order.code}</Text></View> : null}
        </Pressable>
      ))}
    </Screen>
  );
}
