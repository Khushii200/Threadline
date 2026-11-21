import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listProjects } from '@/data/api/orders';
import { label as statusLabel } from '@/domain/orderMachine';
import { AppHeader } from '@/features/shell/AppHeader';
import { relativeTime } from '@/lib/format';
import { Badge, Button, Card, Chip, EmptyState, ErrorState, Screen, SkeletonCard, Text } from '@/ui';

type Filter = 'all' | 'mine' | 'drafts' | 'active' | 'done';

/** Make: everything you are getting made, and whose turn it is. */
export default function Make() {
  const [f, setF] = useState<Filter>('all');
  const q = useQuery({ queryKey: ['projects'], queryFn: listProjects });
  const list = (q.data ?? []).filter((p) =>
    f === 'all' ? true : f === 'mine' ? p.turn === 'designer' && !['closed', 'cancelled'].includes(p.order?.status ?? '') : f === 'drafts' ? p.brief.status === 'draft'
      : f === 'active' ? !!p.order && !['closed', 'cancelled', 'reviewed'].includes(p.order.status) || ['sent', 'quoting', 'quotes_ready'].includes(p.brief.status)
        : ['closed', 'cancelled', 'reviewed'].includes(p.order?.status ?? '') || p.brief.status === 'expired');
  return (
    <Screen name="make" header={<AppHeader title="Make" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Text role="bodyMedium" color="onSurfaceVariant">Everything you are getting made, and whose turn it is.</Text>
      <Button label="New brief" variant="spark" size="lg" icon="add" onPress={() => router.push('/brief/new')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {([['all', 'All'], ['mine', 'Your turn'], ['active', 'Active'], ['drafts', 'Drafts'], ['done', 'Done']] as const).map(([k, l]) => <Chip key={k} label={l} selected={f === k} onPress={() => setF(k)} />)}
      </View>
      {q.isLoading ? <><SkeletonCard /><SkeletonCard /></> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !list.length ? (
        <EmptyState pose="swatches" title={f === 'all' ? 'Nothing here yet' : 'Nothing in this view'} body="Start with a brief and makers your circle trusts will quote." action="Start a brief" onAction={() => router.push('/brief/new')} />
      ) : list.map(({ brief, order, quotes, turn, maker }) => (
        <Card key={brief.id} onPress={() => router.push(order ? { pathname: '/order/[id]', params: { id: order.id } } : { pathname: '/brief/[id]', params: { id: brief.id } })} a11yLabel={brief.title}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text role="titleSmall" style={{ flex: 1 }} numberOfLines={1}>{brief.title}</Text>
            {turn === 'designer' && !['closed', 'cancelled', 'reviewed'].includes(order?.status ?? '') ? <Badge label="Your turn" icon="schedule" tone="spark" filledIcon /> : null}
          </View>
          <Text role="bodySmall" color="onSurfaceVariant">
            {brief.quantity} pcs · {order ? `${statusLabel(order.status)} · ${maker?.businessName} · ${order.code}` : brief.status === 'draft' ? 'Draft' : `${quotes} ${quotes === 1 ? 'quote' : 'quotes'}`}{brief.parentOrderId ? ' · reorder' : ''}
          </Text>
          <Text role="labelSmall" color="outline">Updated {relativeTime(brief.updatedAt)}</Text>
        </Card>
      ))}
    </Screen>
  );
}
