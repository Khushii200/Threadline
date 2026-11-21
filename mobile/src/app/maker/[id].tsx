import React, { useEffect } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getMaker, recordView, toggleFollow, toggleSave } from '@/data/api/designer';
import { startConversation } from '@/data/api/messages';
import { errorMessage, useAction } from '@/data/hooks';
import { formatINR } from '@/domain/money';
import { primaryTrust } from '@/features/designer/cards';
import { formatDate } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Badge, Button, Card, Divider, ErrorState, Icon, IconButton, KeyValue, Notice, Screen, SectionHeader, SkeletonCard, Swatch, Text, TopBar, TrustChip, useToast } from '@/ui';

const CHECK_LABEL = { id: 'ID checked', business: 'Business proof checked', unit_visit: 'Unit visited by our field team', video_call: 'Video check of the unit', first_orders: 'First orders completed well' } as const;

export default function MakerProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['maker', id], queryFn: () => getMaker(id) });
  const view = useAction(recordView);
  const save = useAction(() => toggleSave('maker', id));
  const follow = useAction(() => toggleFollow('maker', id));
  const chat = useAction(startConversation);
  useEffect(() => { if (id) view.mutate(id); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <Screen name="maker" header={<TopBar />}><SkeletonCard lines={4} /><SkeletonCard /></Screen>;
  if (q.isError || !q.data) return <Screen name="maker" header={<TopBar />}><ErrorState title="We could not open this maker" body={errorMessage(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const vm = q.data;
  const m = vm.maker;
  const err = (e: unknown) => toast.show(errorMessage(e), { kind: 'error' });
  const people = vm.vouches.filter((v) => v.relation === 'people' || v.relation === 'you').map((v) => (v.relation === 'you' ? 'You' : v.by.name));

  return (
    <Screen
      name="maker"
      header={<TopBar title={m.businessName} actions={
        <>
          <IconButton icon="bookmark" filled={vm.saved} color={vm.saved ? 'primary' : 'onSurface'} label={vm.saved ? 'Remove from My Book' : 'Save to My Book'} onPress={() => save.mutate(undefined, { onSuccess: (on) => toast.show(on ? 'Saved to My Book' : 'Removed from My Book'), onError: err })} />
        </>
      } />}
      footer={vm.isOwn ? undefined : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button label="Ask a question" variant="tonal" icon="chat" fullWidth disabled={m.verificationStatus === 'unclaimed'} loading={chat.isPending}
              onPress={() => chat.mutate(m.id, { onSuccess: (cid) => router.push({ pathname: '/chat/[id]', params: { id: cid } }), onError: err })} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Request a quote" variant="filled" icon="request_quote" fullWidth disabled={m.verificationStatus === 'unclaimed'}
              onPress={() => router.push({ pathname: '/brief/new', params: { makerId: m.id } })} />
          </View>
        </View>
      )}
    >
      {people.length ? (
        <Notice tone="success" icon="group">{`${people.length > 2 ? `${people.slice(0, 2).join(', ')} and ${people.length - 2} more` : people.join(' and ')} from your circles ${people.length === 1 && people[0] !== 'You' ? 'vouches' : 'vouch'} for this maker`}</Notice>
      ) : null}
      <Swatch tone={m.coverTone} seed={m.id} height={160} label={m.businessName} />
      <View style={{ gap: 6 }}>
        <Text role="headlineSmall" accessibilityRole="header">{m.businessName}</Text>
        <Text role="bodyMedium" color="onSurfaceVariant">{m.crafts.join(', ')} · {m.area ? `${m.area}, ` : ''}{m.city}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <TrustChip kind={primaryTrust(vm.trust, m)} />
          {vm.trust.verified && primaryTrust(vm.trust, m) !== 'verified' ? <TrustChip kind="verified" /> : null}
        </View>
        <Text role="bodySmall" color="onSurfaceVariant">
          {vm.trust.totalVouches} {vm.trust.totalVouches === 1 ? 'vouch' : 'vouches'}, {vm.trust.orderBackedCount} order-backed · {m.ordersCompleted} Threadline {m.ordersCompleted === 1 ? 'order' : 'orders'} completed{m.ratingAvg ? ` · ${m.ratingAvg.toFixed(1)}★ from order reviews` : ''}
        </Text>
      </View>
      {m.verificationStatus === 'unclaimed' ? <Notice tone="info" icon="person_add" title="Not yet on Threadline">A designer added this page and invited them. Once they claim it, you can message them and request quotes.</Notice> : null}
      {vm.isOwn ? <Notice tone="info" title="This is your own maker page">You cannot vouch for, quote or order from your own page.</Notice> : null}
      {m.about ? <Text role="bodyMedium">{m.about}</Text> : null}

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {!vm.isOwn ? <Button label={vm.followed ? 'Following' : 'Follow'} variant="outlined" size="sm" icon={vm.followed ? 'check' : 'add'} onPress={() => follow.mutate(undefined, { onSuccess: (on) => toast.show(on ? `Following ${m.businessName}. New work shows in your feed.` : 'Unfollowed'), onError: err })} /> : null}
        {!vm.isOwn && !vm.canVouchExternal ? <Button label="Vouch for them" variant="outlined" size="sm" icon="handshake" onPress={() => router.push({ pathname: '/vouch', params: { makerId: m.id } })} /> : null}
      </View>

      {m.verificationStatus !== 'unclaimed' ? (
        <Card>
          <Text role="titleSmall">Working terms</Text>
          <KeyValue k="Minimum order" v={m.moq ? `${m.moq} ${m.priceUnit === 'm' ? 'm' : 'pcs'}` : 'Not stated'} mono />
          <KeyValue k="Lead time" v={m.leadTimeDays ? `${m.leadTimeDays} days` : 'Not stated'} mono />
          <KeyValue k="Usual price" v={m.priceMinPaise ? `${formatINR(m.priceMinPaise)} to ${formatINR(m.priceMaxPaise)} / ${m.priceUnit}` : 'On request'} mono />
          <KeyValue k="Free this month" v={`${vm.freeCapacity} pcs`} mono />
          <KeyValue k="Fabric" v={m.fabricSourcing === 'none' ? 'Your fabric (job work)' : m.fabricSourcing === 'on_spec' ? 'Yours or sourced to spec' : 'Sources fabric'} />
          {m.responseTimeHrs ? <KeyValue k="Usually replies" v={m.responseTimeHrs <= 24 ? 'Within a day' : 'Within 2 days'} /> : null}
          {m.languages.length ? <KeyValue k="Speaks" v={m.languages.join(', ')} /> : null}
          <Text role="bodySmall" color="onSurfaceVariant">Usual prices are the maker’s own range. Every brief gets a structured quote.</Text>
        </Card>
      ) : null}

      {vm.portfolio.length ? (
        <>
          <SectionHeader title="Recent work" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
            {vm.portfolio.map((p) => (
              <View key={p.id} style={{ width: '48%', gap: 4 }}>
                <Swatch tone={p.tone} seed={p.id} height={110} label={p.caption} />
                <Text role="bodySmall" numberOfLines={2}>{p.kind === 'video' ? '▶ ' : ''}{p.caption}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <SectionHeader title="Vouches" subtitle="A vouch carries a real name. People from your circles are listed first." />
      {vm.vouches.length ? vm.vouches.map((v) => (
        <View key={v.vouch.id} style={{ gap: 4, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.outlineVariant }}>
          <Text role="bodyMedium">“{v.vouch.line}”</Text>
          <Text role="bodySmall" color="onSurfaceVariant">{v.relation === 'you' ? 'You' : v.by.name}{v.by.detail ? `, ${v.by.detail}` : ''}{v.relation === 'people' ? ' · in your circles' : v.relation === 'friends' ? ' · friend of your circle' : ''}</Text>
          <TrustChip kind={v.vouch.kind === 'order_backed' ? 'order_backed' : 'outside'} detail={v.vouch.kind === 'order_backed' && v.orderQty ? `Order-backed · ${v.orderQty} pcs` : undefined} compact />
        </View>
      )) : <Text role="bodyMedium" color="onSurfaceVariant">No vouches yet. Vouches only come from designers who have worked with them.</Text>}

      {vm.reviews.length ? (
        <>
          <SectionHeader title="Reviews from Threadline orders" />
          {vm.reviews.map((r) => (
            <View key={r.id} style={{ gap: 4 }}>
              <Text role="titleSmall">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</Text>
              {r.text ? <Text role="bodyMedium">{r.text}</Text> : null}
              <Text role="bodySmall" color="onSurfaceVariant">{r.by.name} · {formatDate(r.createdAt)} · order review</Text>
              {r.makerReply ? <Text role="bodySmall" color="onSurfaceVariant">Reply: {r.makerReply}</Text> : null}
              <Divider />
            </View>
          ))}
        </>
      ) : null}

      {vm.checks.length ? (
        <>
          <SectionHeader title="Verification" />
          {vm.checks.map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Icon name="check_circle" color="secondary" filled size={20} />
              <Text role="bodyMedium">{CHECK_LABEL[c.kind]}</Text>
            </View>
          ))}
        </>
      ) : m.verificationStatus === 'new' || m.verificationStatus === 'pending' ? (
        <Badge label={m.verificationStatus === 'pending' ? 'Verification in progress' : 'New: not verified yet'} icon="hourglass_top" tone="neutral" />
      ) : null}
      <Notice tone="info" icon="lock">Phone numbers stay hidden until you book. Payment is only protected inside Threadline.</Notice>
    </Screen>
  );
}
