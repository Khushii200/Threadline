import React from 'react';
import { Image, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { publicMaker } from '@/data/api/maker';
import { errorMessage, useSession } from '@/data/hooks';
import { formatINR } from '@/domain/money';
import { Button, Card, EmptyState, KeyValue, Logo, Notice, Screen, SectionHeader, SkeletonCard, Swatch, Text, TopBar, TrustChip } from '@/ui';

/** Public maker page (IA Web 1): opened from a WhatsApp link, no login. You sign in only to act. */
export default function PublicMaker() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { data: session } = useSession();
  const q = useQuery({ queryKey: ['public-maker', slug], queryFn: () => publicMaker(slug) });
  if (q.isLoading) return <Screen name="public-maker" header={<TopBar />}><SkeletonCard lines={5} /></Screen>;
  if (q.isError || !q.data) return <Screen name="public-maker" header={<TopBar />}><EmptyState title="Page not found" body={errorMessage(q.error)} action="Go to Threadline" onAction={() => router.replace('/')} /></Screen>;
  const { maker: m, vouches, orderBacked, portfolio, free } = q.data;
  const act = () => {
    if (session?.activeKind === 'designer') router.push({ pathname: '/maker/[id]', params: { id: m.id } });
    else router.push('/login');
  };
  return (
    <Screen name="public-maker" header={<TopBar back={router.canGoBack()} actions={<Logo size={18} />} />}
      footer={<>
        <Button label="Request a quote" size="lg" onPress={act} />
        <Text role="bodySmall" color="onSurfaceVariant" align="center">Browsing is open. You only sign in when you save, ask or request a quote.</Text>
      </>}>
      <Swatch tone={m.coverTone} seed={m.id} height={150} label={m.businessName} />
      <Text role="headlineSmall">{m.businessName}</Text>
      <Text role="bodyMedium" color="onSurfaceVariant">{m.crafts.join(', ')} · {m.area ? `${m.area}, ` : ''}{m.city}</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {m.verificationStatus === 'verified' ? <TrustChip kind="verified" /> : m.verificationStatus === 'unclaimed' ? <TrustChip kind="unclaimed" /> : <TrustChip kind="new" />}
      </View>
      <Text role="bodySmall" color="onSurfaceVariant">{vouches.length} {vouches.length === 1 ? 'vouch' : 'vouches'}, {orderBacked} order-backed · {m.ordersCompleted} Threadline orders completed</Text>
      {m.about ? <Text role="bodyMedium">{m.about}</Text> : null}
      {m.verificationStatus !== 'unclaimed' ? (
        <Card>
          <Text role="titleSmall">Working terms</Text>
          <KeyValue k="Minimum order" v={`${m.moq} pcs`} mono />
          <KeyValue k="Lead time" v={`${m.leadTimeDays} days`} mono />
          <KeyValue k="Usual price" v={`${formatINR(m.priceMinPaise)} to ${formatINR(m.priceMaxPaise)} / ${m.priceUnit}`} mono />
          <KeyValue k="Free this month" v={`${free} pcs`} mono />
          <KeyValue k="Fabric" v={m.fabricSourcing === 'none' ? 'Your fabric' : 'Yours or sourced'} />
        </Card>
      ) : null}
      {portfolio.length ? (
        <>
          <SectionHeader title="Recent work" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
            {portfolio.map((p) => (
              <View key={p.id} style={{ width: '48%', gap: 4 }}>
                {p.mediaUri ? <Image source={{ uri: p.mediaUri }} style={{ height: 110, borderRadius: 12 }} /> : <Swatch tone={p.tone} seed={p.id} height={110} label={p.caption} />}
                <Text role="bodySmall">{p.caption}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
      <SectionHeader title="Vouches" subtitle="A vouch carries a real name. Sign in and vouches from people you know move to the top." />
      {vouches.map(({ vouch, by, qty }) => (
        <View key={vouch.id} style={{ gap: 2 }}>
          <Text role="bodyMedium">“{vouch.line}”</Text>
          <Text role="bodySmall" color="onSurfaceVariant">{by.name}{by.detail ? `, ${by.detail}` : ''}</Text>
          <TrustChip kind={vouch.kind === 'order_backed' ? 'order_backed' : 'outside'} detail={vouch.kind === 'order_backed' && qty ? `Order-backed · ${qty} pcs` : undefined} compact />
        </View>
      ))}
      <Notice tone="info" icon="lock">Phone numbers stay hidden until you book. Payment is only protected inside Threadline.</Notice>
    </Screen>
  );
}
