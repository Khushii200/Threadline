import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { sendBrief, shortlistFor } from '@/data/api/orders';
import { errorMessage, useAction } from '@/data/hooks';
import { narrowingCopy } from '@/domain/matching';
import type { MakerProfile, MatchReason } from '@/domain/types';
import { priceLabel } from '@/features/designer/cards';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Button, EmptyState, ErrorState, Icon, Notice, Screen, SectionHeader, SkeletonCard, Swatch, Text, TopBar, TrustChip, type TrustKind, useToast } from '@/ui';

const TRUST: Record<MatchReason, TrustKind> = { network_vouch: 'network', friend_of_circle: 'friends', verified: 'verified', my_book: 'network', direct_request: 'network', direct_reorder: 'order_backed', widened: 'verified', pm_selected: 'verified' };

/** Vouched shortlist (IA flow 07): 3 to 5 makers, each labelled why. Nothing is sent until you choose. */
export default function Shortlist() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['shortlist', id], queryFn: () => shortlistFor(id) });
  const send = useAction(({ ids, reasons }: { ids: string[]; reasons: Record<string, { reason: MatchReason; detail: string }> }) => sendBrief(id, ids, reasons));
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (q.data && !picked.length) setPicked([...q.data.directMakers.map((m) => m.id), ...q.data.shortlist.map((c) => c.maker.id)].slice(0, q.data.settings.shortlistMax));
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <Screen name="shortlist" header={<TopBar title="Makers for your brief" />}><Text role="bodyMedium" color="onSurfaceVariant">Finding makers who fit, people you know first…</Text><SkeletonCard /><SkeletonCard /><SkeletonCard /></Screen>;
  if (q.isError || !q.data) return <Screen name="shortlist" header={<TopBar />}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const d = q.data;
  const reasons: Record<string, { reason: MatchReason; detail: string }> = Object.fromEntries([
    ...d.directMakers.map((m) => [m.id, { reason: 'direct_request' as MatchReason, detail: 'You asked this maker to quote' }]),
    ...d.shortlist.map((c) => [c.maker.id, { reason: c.reason, detail: c.reasonDetail }]),
  ]);
  const toggle = (mid: string) => setPicked(picked.includes(mid) ? picked.filter((x) => x !== mid) : picked.length >= d.settings.shortlistMax ? picked : [...picked, mid]);
  const row = (m: MakerProfile, why: string, kind: TrustKind, fit: string[], misfit: string[]) => {
    const on = picked.includes(m.id);
    return (
      <Pressable key={m.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${m.businessName}. ${why}`} onPress={() => toggle(m.id)}
        style={{ flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: on ? 2 : 1, borderColor: on ? colors.primary : colors.outlineVariant, backgroundColor: on ? colors.primaryContainer : colors.surfaceContainerLowest }}>
        <Swatch tone={m.coverTone} seed={m.id} height={72} style={{ width: 72 }} showPlaceholderTag={false} label={m.businessName} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text role="titleSmall" numberOfLines={1}>{m.businessName}</Text>
          <Text role="bodySmall" color="onSurfaceVariant">{m.crafts[0]} · {m.city} · {priceLabel(m)}</Text>
          <TrustChip kind={kind} detail={why} compact />
          {fit.length ? <Text role="labelSmall" color="onSurfaceVariant">{fit.join(' · ')}</Text> : null}
          {misfit.map((x) => <Text key={x} role="labelSmall" color="tertiary">• {x}</Text>)}
        </View>
        <Icon name={on ? 'check_box' : 'check_box_outline_blank'} color={on ? 'primary' : 'outline'} filled={on} />
      </Pressable>
    );
  };
  const total = d.directMakers.length + d.shortlist.length;
  return (
    <Screen name="shortlist" header={<TopBar title="Makers for your brief" subtitle="Ranked by who you know, then by fit" />}
      footer={total ? <Button label={`Send brief to ${picked.length} ${picked.length === 1 ? 'maker' : 'makers'}`} size="lg" commits disabled={!picked.length} loading={send.isPending}
        onPress={() => send.mutate({ ids: picked, reasons }, { onSuccess: () => { toast.show(`Brief sent to ${picked.length} makers`); router.dismissTo({ pathname: '/brief/[id]', params: { id } }); }, onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) })} /> : undefined}>
      {d.fellBack ? (
        <Notice tone="info" icon="groups" title="No one you know has used these makers yet">
          {d.fellBack === 'friend_of_circle' ? 'Showing makers vouched for by friends of your circles, then Verified makers.' : 'Ranked by Verified status and Threadline orders instead. Ask your circle who they use.'}
        </Notice>
      ) : null}
      {d.directMakers.length ? <><SectionHeader title="You asked for" />{d.directMakers.map((m) => row(m, 'You asked this maker to quote', 'network', [], []))}</> : null}
      {d.shortlist.length ? <SectionHeader title="Suggested" subtitle={`Pick up to ${d.settings.shortlistMax}. Each one says why it is here.`} /> : null}
      {d.shortlist.map((c) => row(c.maker, c.reasonDetail, TRUST[c.reason], c.fit, c.misfit))}
      {!total ? (
        <EmptyState pose="shopping" title="No makers fit this brief yet" body={d.narrowing.length ? `What is narrowing it: ${d.narrowing.map((n) => narrowingCopy[n].toLowerCase()).join('; ')}.` : 'Try loosening the quantity, date or price.'} action="Edit the brief" onAction={() => router.back()} />
      ) : total < d.settings.shortlistMin && d.narrowing.length ? (
        <Notice tone="warning" icon="info" title={`Only ${total} ${total === 1 ? 'maker fits' : 'makers fit'}`}>{`What is narrowing it: ${d.narrowing.map((n) => narrowingCopy[n].toLowerCase()).join('; ')}.`}</Notice>
      ) : null}
      <View style={{ gap: 6, padding: 12, borderRadius: radius.md, backgroundColor: colors.surfaceContainerHigh }}>
        <Text role="titleSmall">What happens when you send</Text>
        {['All selected makers get the brief at the same time.', 'If a maker declines, you never see it. You only see offers.', 'Fewer than 3 quotes in 24 hours and we offer to widen the search.', 'Every quote uses the same form, so prices compare like for like.'].map((t) => (
          <View key={t} style={{ flexDirection: 'row', gap: 6 }}><Icon name="check" size={16} color="onSurfaceVariant" /><Text role="bodySmall" style={{ flex: 1 }}>{t}</Text></View>
        ))}
      </View>
    </Screen>
  );
}
