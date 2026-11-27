import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listMakerOrders } from '@/data/api/maker';
import { formatINR } from '@/domain/money';
import { AppHeader } from '@/features/shell/AppHeader';
import { formatDate, timeLeft } from '@/lib/format';
import { Badge, Card, Chip, EmptyState, ErrorState, Mono, Screen, SkeletonCard, Text } from '@/ui';

type F = 'active' | 'yours' | 'done';

export default function MakerOrders() {
  const [f, setF] = useState<F>('active');
  const q = useQuery({ queryKey: ['maker-orders'], queryFn: listMakerOrders });
  const done = (s: string) => ['closed', 'reviewed', 'cancelled', 'part_refunded', 'declined_by_maker', 'maker_not_confirmed'].includes(s);
  const list = (q.data ?? []).filter((x) => (f === 'done' ? done(x.order.status) : f === 'yours' ? x.myTurn && !done(x.order.status) : !done(x.order.status)));
  return (
    <Screen name="maker-orders" header={<AppHeader title="Orders" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Active" selected={f === 'active'} onPress={() => setF('active')} />
        <Chip label="Your turn" count={(q.data ?? []).filter((x) => x.myTurn && !done(x.order.status)).length} selected={f === 'yours'} onPress={() => setF('yours')} />
        <Chip label="Done" selected={f === 'done'} onPress={() => setF('done')} />
      </View>
      {q.isLoading ? <><SkeletonCard /><SkeletonCard /></> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !list.length ? (
        <EmptyState pose={f === 'active' ? 'working' : null} compact={f !== 'active'} title={f === 'done' ? 'No finished orders yet' : 'No orders here'} body="When a designer books your quote, the order appears here with what to do next." action={f !== 'done' ? 'See requests' : undefined} onAction={() => router.push('/(maker)/requests')} />
      ) : list.map(({ order: o, brief, designer, meta, myTurn, held }) => (
        <Card key={o.id} onPress={() => router.push({ pathname: '/order/[id]', params: { id: o.id } })} a11yLabel={`${brief.title}, ${meta.label}`}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text role="titleSmall" style={{ flex: 1 }} numberOfLines={1}>{brief.title}</Text>
            {myTurn && !done(o.status) ? <Badge label="Your turn" icon="schedule" tone="spark" filledIcon /> : <Badge label={meta.label} tone="neutral" />}
          </View>
          <Text role="bodySmall" color="onSurfaceVariant">{designer.name} · {o.code} · {o.quantity} pcs</Text>
          <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
            <Mono size="monoSmall">{formatINR(o.agreedTotalPaise)}</Mono>
            {held ? <Text role="bodySmall" color="onSurfaceVariant">{formatINR(held)} still to come</Text> : null}
            {o.status === 'paid_protected' && o.confirmBy ? <Text role="bodySmall" color="tertiary">Confirm within {timeLeft(o.confirmBy)}</Text> : !done(o.status) ? <Text role="bodySmall" color="onSurfaceVariant">Due {formatDate(o.revisedDueDate ?? o.dueDate, false)}</Text> : null}
          </View>
        </Card>
      ))}
    </Screen>
  );
}
