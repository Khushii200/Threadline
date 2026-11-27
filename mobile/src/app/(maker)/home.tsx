import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { growthStats, listMakerOrders, listRequests, makerPayments } from '@/data/api/maker';
import { useSession } from '@/data/hooks';
import { formatINR } from '@/domain/money';
import { AppHeader } from '@/features/shell/AppHeader';
import { NeedsYou } from '@/features/shell/NeedsYou';
import { formatDate, greeting, timeLeft } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Badge, Button, Card, ListRow, Mono, Notice, Screen, SectionHeader, SkeletonCard, Text, TrustChip } from '@/ui';

/** Maker home: what needs you, what is due, what you will be paid, and how the page is doing. */
export default function MakerHome() {
  const { colors } = useTheme();
  const { data: session } = useSession();
  const m = session?.activeMaker;
  const reqs = useQuery({ queryKey: ['requests'], queryFn: listRequests });
  const orders = useQuery({ queryKey: ['maker-orders'], queryFn: listMakerOrders });
  const pay = useQuery({ queryKey: ['maker-payments'], queryFn: makerPayments });
  const g = useQuery({ queryKey: ['growth'], queryFn: growthStats });
  const fresh = (reqs.data ?? []).filter((r) => r.tab === 'new');
  const active = (orders.data ?? []).filter((x) => !['closed', 'reviewed', 'cancelled', 'part_refunded', 'declined_by_maker', 'maker_not_confirmed'].includes(x.order.status));
  const dueSoon = [...active].filter((x) => x.order.dueDate).sort((a, b) => (a.order.revisedDueDate ?? a.order.dueDate)!.localeCompare((b.order.revisedDueDate ?? b.order.dueDate)!)).slice(0, 3);
  const free = m ? m.monthlyCapacityPcs - m.capacityCommittedPcs : 0;
  const pct = m && m.monthlyCapacityPcs ? m.capacityCommittedPcs / m.monthlyCapacityPcs : 0;

  return (
    <Screen name="maker-home" header={<AppHeader showLogo />} onRefresh={() => { reqs.refetch(); orders.refetch(); pay.refetch(); }} refreshing={reqs.isRefetching}>
      <View style={{ gap: 6 }}>
        <Text role="headlineSmall" accessibilityRole="header">{greeting()}, {(m?.ownerName || session?.user.fullName || 'there').split(' ')[0]}</Text>
        {m ? <TrustChip kind={m.verificationStatus === 'verified' ? 'verified' : m.verificationStatus === 'pending' ? 'pending' : 'new'} /> : null}
      </View>
      {m && m.verificationStatus !== 'verified' ? <Notice tone="info" icon="verified" action="Finish verification" onAction={() => router.push('/(maker)/profile')}>{m.verificationStatus === 'pending' ? 'Your documents are with our team. Next: a visit or video call to your unit.' : 'Upload your ID and business proof to start verification. Verified makers rank higher.'}</Notice> : null}
      <NeedsYou />

      <SectionHeader title="New requests" action={fresh.length ? 'All requests' : undefined} onAction={() => router.push('/(maker)/requests')} />
      {reqs.isLoading ? <SkeletonCard /> : fresh.length ? fresh.slice(0, 3).map((r) => (
        <ListRow key={r.brief.id} icon="inbox" title={`${r.brief.title} · ${r.brief.quantity} pcs`} subtitle={`${r.designer.name}${r.brief.targetPricePaise ? ` · budget ${formatINR(r.brief.targetPricePaise)}/pc` : ''}${r.brief.deadline ? ` · by ${formatDate(r.brief.deadline, false)}` : ''}`} onPress={() => router.push({ pathname: '/request/[id]', params: { id: r.brief.id } })} />
      )) : <Text role="bodySmall" color="onSurfaceVariant">No new requests. They reach you when a brief fits your craft, minimum and free capacity.</Text>}

      <SectionHeader title="Active orders" action={active.length ? 'All orders' : undefined} onAction={() => router.push('/(maker)/orders')} />
      {orders.isLoading ? <SkeletonCard /> : active.length ? dueSoon.map(({ order: o, brief, meta, myTurn }) => (
        <Card key={o.id} onPress={() => router.push({ pathname: '/order/[id]', params: { id: o.id } })} a11yLabel={brief.title}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text role="titleSmall" style={{ flex: 1 }} numberOfLines={1}>{brief.title}</Text>
            {myTurn ? <Badge label="Your turn" icon="schedule" tone="spark" filledIcon /> : <Badge label={meta.label} tone="neutral" />}
          </View>
          <Text role="bodySmall" color="onSurfaceVariant">{o.code} · {o.status === 'paid_protected' && o.confirmBy ? `confirm within ${timeLeft(o.confirmBy)}` : `due ${formatDate(o.revisedDueDate ?? o.dueDate)}`}</Text>
        </Card>
      )) : <Text role="bodySmall" color="onSurfaceVariant">No active orders.</Text>}

      {m ? (
        <Card>
          <Text role="titleSmall">Capacity this month</Text>
          <View style={{ height: 10, borderRadius: radius.full, backgroundColor: colors.surfaceContainerHighest, overflow: 'hidden' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: m.monthlyCapacityPcs, now: m.capacityCommittedPcs }}>
            <View style={{ width: `${Math.min(100, pct * 100)}%`, height: '100%', backgroundColor: colors.secondary }} />
          </View>
          <Text role="bodySmall" color="onSurfaceVariant"><Mono size="monoSmall">{free}</Mono> pieces free of <Mono size="monoSmall">{m.monthlyCapacityPcs}</Mono>. Requests only reach you when they fit.</Text>
        </Card>
      ) : null}

      {pay.data ? (
        <Card onPress={() => router.push('/(maker)/payments')} a11yLabel="Payments">
          <Text role="titleSmall">Payments</Text>
          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
            <View><Text role="bodySmall" color="onSurfaceVariant">Earned</Text><Mono size="monoLarge">{formatINR(pay.data.totals.earned)}</Mono></View>
            <View><Text role="bodySmall" color="onSurfaceVariant">On the way</Text><Mono size="monoLarge">{formatINR(pay.data.totals.onTheWay)}</Mono></View>
            <View><Text role="bodySmall" color="onSurfaceVariant">Still to come</Text><Mono size="monoLarge">{formatINR(pay.data.totals.balanceDue)}</Mono></View>
          </View>
          <Text role="labelSmall" color="outline">Test payouts</Text>
        </Card>
      ) : null}

      {g.data ? (
        <Card>
          <Text role="titleSmall">How your page is doing</Text>
          <Text role="bodySmall" color="onSurfaceVariant">{g.data.stats.views} page views · {g.data.stats.requests} requests · {g.data.stats.won} of {g.data.stats.quotes} quotes won · {g.data.stats.followers} followers</Text>
          {g.data.tips[0] ? <Text role="bodySmall">Tip: {g.data.tips[0].text}</Text> : null}
          <Button label="Post your work" variant="tonal" size="sm" icon="photo_camera" onPress={() => router.push('/(maker)/profile')} />
        </Card>
      ) : null}
    </Screen>
  );
}
