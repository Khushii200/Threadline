import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { designerHome } from '@/data/api/designer';
import { label as statusLabel, statusMeta } from '@/domain/orderMachine';
import { MakerTile, Rail } from '@/features/designer/cards';
import { FeedPost } from '@/features/designer/FeedPost';
import { AppHeader } from '@/features/shell/AppHeader';
import { NeedsYou } from '@/features/shell/NeedsYou';
import { greeting, relativeTime } from '@/lib/format';
import { Badge, Button, Card, EmptyState, ErrorState, Icon, ListRow, Screen, SectionHeader, SkeletonCard, Swatch, Text } from '@/ui';
import { Pressable } from 'react-native';

export default function DesignerHome() {
  const q = useQuery({ queryKey: ['home'], queryFn: designerHome });
  const d = q.data;
  return (
    <Screen name="designer-home" header={<AppHeader showLogo />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ gap: 4 }}>
        <Text role="headlineSmall" accessibilityRole="header">{greeting()}, {d?.me.displayName ?? ''}</Text>
        {d && d.me.ordersPlaced === 0 ? <Badge label="First order: platform fee waived" icon="sell" tone="secondary" /> : null}
      </View>
      <Button label="Start a brief" variant="spark" size="lg" icon="add" onPress={() => router.push('/brief/new')} />
      <NeedsYou />
      {q.isLoading ? <><SkeletonCard /><SkeletonCard /></> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : d ? (
        <>
          {d.drafts.length || d.openBriefs.length ? (
            <>
              <SectionHeader title="Your projects" action="All projects" onAction={() => router.push('/(designer)/make')} />
              {[...d.openBriefs, ...d.drafts].slice(0, 3).map((b) => (
                <Card key={b.id} onPress={() => router.push({ pathname: '/brief/[id]', params: { id: b.id } })} a11yLabel={b.title}>
                  <Badge label={b.status === 'draft' ? 'Draft brief' : b.status === 'quotes_ready' ? 'Quotes ready' : 'Waiting for quotes'} tone={b.status === 'quotes_ready' ? 'spark' : 'neutral'} icon={b.status === 'draft' ? 'draft' : 'request_quote'} />
                  <Text role="titleSmall">{b.title}</Text>
                  <Text role="bodySmall" color="onSurfaceVariant">{b.spec.fabric ?? b.category} · {b.quantity} pcs</Text>
                </Card>
              ))}
            </>
          ) : null}

          <SectionHeader title="In production" />
          {d.activeOrders.length ? d.activeOrders.map(({ order, maker, brief, last }) => (
            <Card key={order.id} onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })} a11yLabel={`${brief.title} with ${maker.businessName}, ${statusLabel(order.status)}`}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Text role="titleSmall" style={{ flex: 1 }}>{brief.title}</Text>
                {statusMeta[order.status].turn === 'designer' ? <Badge label="Your turn" icon="schedule" tone="spark" filledIcon /> : <Badge label={statusLabel(order.status)} tone="neutral" />}
              </View>
              <Text role="bodySmall" color="onSurfaceVariant">{maker.businessName} · {order.code}</Text>
              {last ? <Text role="bodySmall" numberOfLines={2}>“{last.note}” · {relativeTime(last.createdAt)}</Text> : null}
            </Card>
          )) : (
            <EmptyState compact pose={null} title="No orders in production yet" body="When a maker confirms, live stage updates appear here." />
          )}

          {d.recommended.length ? (
            <Rail title="From your circles" subtitle="Makers people you know vouch for" action="See all" onAction={() => router.push('/(designer)/discover')}>
              {d.recommended.map((vm) => <MakerTile key={vm.maker.id} vm={vm} />)}
            </Rail>
          ) : !d.hasNetwork ? (
            <Card tone="secondaryContainer" onPress={() => router.push('/(designer)/circles')}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Icon name="groups" color="onSecondaryContainer" />
                <Text role="titleSmall" color="onSecondaryContainer" style={{ flex: 1 }}>Join a circle to see makers people you know trust</Text>
                <Icon name="chevron_right" color="onSecondaryContainer" />
              </View>
            </Card>
          ) : null}

          {d.newFromFollowed.length ? (
            <Rail title="New from makers you follow" action="Work feed" onAction={() => router.push('/(designer)/discover')}>
              {d.newFromFollowed.map(({ post, maker }) => (
                <Pressable key={post.id} accessibilityRole="button" accessibilityLabel={`${post.title} by ${maker.businessName}`} onPress={() => router.push({ pathname: '/maker/[id]', params: { id: maker.id } })} style={{ width: 160, gap: 4 }}>
                  <Swatch tone={post.tone} seed={post.id} height={120} label={post.title} />
                  <Text role="bodySmall" numberOfLines={1} weight="semibold">{post.title}</Text>
                  <Text role="labelSmall" color="onSurfaceVariant" numberOfLines={1}>{maker.businessName}</Text>
                </Pressable>
              ))}
            </Rail>
          ) : null}

          {d.pulse.length ? (
            <>
              <SectionHeader title="Circle Pulse" subtitle="This week in your circles" action="Circles" onAction={() => router.push('/(designer)/circles')} />
              {d.pulse.slice(0, 2).map((f) => <FeedPost key={f.post.id} item={f} canReply={false} />)}
            </>
          ) : null}

          {d.recent.length ? <Rail title="Recently viewed">{d.recent.map((vm) => <MakerTile key={vm.maker.id} vm={vm} />)}</Rail> : null}

          {d.saved.length || d.savedMaterials.length ? (
            <>
              <SectionHeader title="Saved" action="My Book" onAction={() => router.push('/(designer)/book')} />
              {d.saved.slice(0, 3).map((vm) => <ListRow key={vm.maker.id} icon="storefront" title={vm.maker.businessName} subtitle={vm.why} onPress={() => router.push({ pathname: '/maker/[id]', params: { id: vm.maker.id } })} />)}
              {d.savedMaterials.slice(0, 2).map((m) => <ListRow key={m.id} icon="texture" title={m.name} subtitle={`${m.fibre} · ${m.originCity}`} onPress={() => router.push({ pathname: '/material/[id]', params: { id: m.id } })} />)}
            </>
          ) : null}

          <SectionHeader title="Guides" />
          {GUIDES.map((g) => <ListRow key={g.slug} icon="menu_book" title={g.title} subtitle={g.subtitle} onPress={() => router.push({ pathname: '/guide/[slug]', params: { slug: g.slug } })} />)}
        </>
      ) : null}
    </Screen>
  );
}

const GUIDES = [
  { slug: 'first-brief', title: 'Writing your first brief', subtitle: 'What makers need to quote accurately' },
  { slug: 'block-print', title: 'How block printing works', subtitle: 'Why each colour adds a day' },
  { slug: 'protected-payment', title: 'How protected payment works', subtitle: 'When the maker gets paid, and what you can do' },
];
