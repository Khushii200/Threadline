import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { startConversation } from '@/data/api/messages';
import { answerQuestion, demoActAsMaker, getBrief, widenSearch, type BriefMakerVM } from '@/data/api/orders';
import { errorMessage, useAction } from '@/data/hooks';
import { formatINR } from '@/domain/money';
import { BriefBuilder } from '@/features/brief/BriefBuilder';
import { formatDate } from '@/lib/format';
import { backendMode } from '@/data/backend';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { AvatarStack, Badge, Button, Card, Chip, EmptyState, ErrorState, Icon, Mascot, Mono, Notice, Screen, SectionHeader, SkeletonCard, Text, TextField, TopBar, TrustChip, useToast } from '@/ui';

export default function BriefPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['brief', id], queryFn: () => getBrief(id) });
  if (q.isLoading) return <Screen name="brief" header={<TopBar />}><SkeletonCard lines={4} /></Screen>;
  if (q.isError || !q.data) return <Screen name="brief" header={<TopBar />}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const b = q.data.brief;
  if (b.status === 'draft') {
    return <BriefBuilder briefId={b.id} initial={{
      title: b.title, category: b.category, productType: b.productType, description: b.description, quantity: b.quantity, sizes: b.sizes, spec: b.spec,
      target: b.targetPricePaise ? String(b.targetPricePaise / 100) : '', deadline: b.deadline, deliverCity: b.deliverCity, productionCity: b.productionCity,
      fabricSupply: b.fabricSupply, fabricPrefs: b.fabricPrefs, materialId: b.materialId, hasTechPack: b.hasTechPack, techPackName: b.techPackName, runMode: b.runMode,
      files: q.data.attachments.map((a) => ({ uri: a.uri, name: a.name, kind: a.kind })),
    }} />;
  }
  return <Quotes data={q.data} />;
}

type Data = Awaited<ReturnType<typeof getBrief>>;

function bestFit(rows: BriefMakerVM[]): BriefMakerVM | undefined {
  const ok = rows.filter((r) => r.quote && r.quote.isComplete && !r.flags.some((f) => f.message.includes('expired')));
  const tier = (r: BriefMakerVM) => (r.bm.reason === 'network_vouch' || r.bm.reason === 'direct_reorder' || r.bm.reason === 'direct_request' ? 0 : r.bm.reason === 'friend_of_circle' ? 1 : 2);
  return [...ok].sort((x, y) => (x.flags.length - y.flags.length) || (tier(x) - tier(y)) || (x.quote!.landedPerPiecePaise - y.quote!.landedPerPiecePaise))[0];
}

function Quotes({ data }: { data: Data }) {
  const { colors } = useTheme();
  const toast = useToast();
  const b = data.brief;
  const quoted = data.makers.filter((m) => m.quote);
  const [pickedState, setPicked] = useState<string[] | null>(null);
  const picked = pickedState ?? quoted.slice(0, 3).map((m) => m.maker.id);
  const compare = quoted.filter((m) => picked.includes(m.maker.id)).slice(0, 3);
  const best = useMemo(() => bestFit(quoted), [quoted]);
  const widen = useAction(widenSearch);
  const demo = useAction(demoActAsMaker);
  const chat = useAction(startConversation);
  const answer = useAction(({ qid, text }: { qid: string; text: string }) => answerQuestion(qid, text));
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const err = (e: unknown) => toast.show(errorMessage(e), { kind: 'error' });
  const waiting = data.makers.filter((m) => !m.quote);

  const rows: { label: string; get: (m: BriefMakerVM) => string; strong?: boolean }[] = [
    { label: 'Price per piece', get: (m) => formatINR(m.quote!.pricePerPiecePaise) },
    { label: 'Production', get: (m) => formatINR(m.totals!.productionPaise) },
    { label: 'Fabric', get: (m) => (m.quote!.fabricCostPaise ? formatINR(m.quote!.fabricCostPaise) : m.quote!.exclusions.includes('Fabric') ? 'You supply' : 'Included') },
    { label: 'Sample', get: (m) => (m.quote!.sampleCostPaise ? formatINR(m.quote!.sampleCostPaise) : 'Included') },
    { label: 'Delivery', get: (m) => (m.quote!.deliveryCostPaise ? formatINR(m.quote!.deliveryCostPaise) : m.quote!.inclusions.includes('Delivery to designer') ? 'Included' : 'Not stated') },
    { label: 'Other', get: (m) => (m.totals!.otherPaise ? formatINR(m.totals!.otherPaise) : '—') },
    { label: `GST`, get: (m) => `${m.quote!.gstRatePct}% · ${formatINR(m.totals!.gstPaise)}` },
    { label: 'Total', get: (m) => formatINR(m.quote!.totalPaise), strong: true },
    { label: 'Landed per piece', get: (m) => formatINR(m.quote!.landedPerPiecePaise), strong: true },
    { label: 'MOQ', get: (m) => `${m.quote!.moq} pcs` },
    { label: 'Lead time', get: (m) => `${m.quote!.leadTimeDays} days` },
    { label: 'Valid until', get: (m) => formatDate(m.quote!.validUntil, false) },
  ];

  return (
    <Screen name="quotes" header={<TopBar title={b.title} subtitle={`${b.quantity} pcs · ${b.status === 'booked' ? 'booked' : `${quoted.length} of ${data.makers.length} quoted`}`} />}>
      <Card tone="primary">
        <Text role="labelMedium" color="onPrimary">YOUR BRIEF</Text>
        <Text role="titleMedium" color="onPrimary">{b.title}</Text>
        <Text role="bodySmall" color="onPrimary">{[b.spec.fabric, b.spec.colours ? `${b.spec.colours} colours` : null, `${b.quantity} pcs`, b.targetPricePaise ? `Target ${formatINR(b.targetPricePaise)}/pc` : null, b.fabricSupply === 'designer' ? 'You supply fabric' : 'Maker sources fabric', b.deadline ? `By ${formatDate(b.deadline, false)}` : null].filter(Boolean).join(' · ')}</Text>
      </Card>

      {data.order ? (
        <Notice tone="success" icon="check_circle" title={`Booked with ${data.makers.find((m) => m.maker.id === data.order!.makerId)?.maker.businessName ?? 'the maker'}`} action="Open the Order Thread" onAction={() => router.push({ pathname: '/order/[id]', params: { id: data.order!.id } })}>{`Order ${data.order.code}`}</Notice>
      ) : null}

      {!quoted.length && !data.order ? (
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Mascot pose="working" height={110} label="Waiting for quotes" />
          <Text role="titleLarge" align="center">Waiting for quotes</Text>
          <Text role="bodyMedium" color="onSurfaceVariant" align="center">Makers usually reply within a day. You do not need to keep this page open; each quote reaches you in notifications.</Text>
        </View>
      ) : null}

      {data.shouldWiden && !data.order ? (
        <Notice tone="info" icon="info" title={`Only ${quoted.length} ${quoted.length === 1 ? 'quote' : 'quotes'} after ${data.settings.quotesWindowHours} hours`} action="Send to 2 more makers who fit" onAction={() => widen.mutate(b.id, { onSuccess: (names) => toast.show(names.length ? `Sent to ${names.join(' and ')}` : 'No more makers fit right now. Try loosening the brief.'), onError: err })}>
          We can widen the search for you. Nothing changes on your side.
        </Notice>
      ) : null}

      {waiting.length && !data.order ? (
        <>
          <SectionHeader title="Waiting on" subtitle="You only ever see offers. If a maker passes, they simply drop off this list." />
          <AvatarStack names={waiting.map((w) => w.maker.businessName)} label={`${waiting.length} ${waiting.length === 1 ? 'maker' : 'makers'} reviewing`} />
          {waiting.map((w) => (
            <View key={w.maker.id} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Text role="bodyMedium" style={{ flex: 1 }} numberOfLines={1}>{w.maker.businessName}</Text>
              <Badge label={w.bm.status === 'asked' ? 'Asked a question' : w.bm.status === 'opened' ? 'Opened your brief' : 'Sent'} tone="neutral" />
              </View>
              {backendMode === 'local' ? (
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  <Button label="Demo: quote" variant="outlined" size="sm" onPress={() => demo.mutate({ kind: 'quote', briefId: b.id, makerId: w.maker.id }, { onSuccess: () => toast.show(`${w.maker.businessName} quoted (demo)`), onError: err })} />
                  <Button label="Demo: decline" variant="text" size="sm" onPress={() => demo.mutate({ kind: 'decline', briefId: b.id, makerId: w.maker.id }, { onSuccess: () => toast.show('Declined (demo). It disappears from your list.'), onError: err })} />
                </View>
              ) : null}
            </View>
          ))}
          {backendMode === 'local' ? <Text role="labelSmall" color="outline">Demo buttons act as the maker, using that maker’s real quote form and usual prices. Makers get their own app in Phase 4.</Text> : null}
        </>
      ) : null}

      {data.questions.length ? (
        <>
          <SectionHeader title="Questions from makers" />
          {data.questions.map(({ q, maker }) => (
            <Card key={q.id}>
              <Text role="labelMedium" color="onSurfaceVariant">{maker.businessName} asks, before quoting</Text>
              <Text role="bodyMedium">“{q.question}”</Text>
              {q.answer ? <Text role="bodySmall" color="onSurfaceVariant">You answered: {q.answer}</Text> : (
                <>
                  <TextField label="Your answer" value={answers[q.id] ?? ''} onChangeText={(t) => setAnswers({ ...answers, [q.id]: t })} />
                  <Button label="Send answer" variant="tonal" size="sm" onPress={() => answer.mutate({ qid: q.id, text: answers[q.id] ?? '' }, { onSuccess: () => toast.show('Answer sent'), onError: err })} />
                </>
              )}
            </Card>
          ))}
        </>
      ) : null}

      {quoted.length ? (
        <>
          <SectionHeader title={`${quoted.length} ${quoted.length === 1 ? 'quote' : 'quotes'}, side by side`} subtitle={`Same form, like for like. Quotes are valid for ${data.settings.quoteValidityDays} days.`} />
          {quoted.length > 3 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {quoted.map((m) => <Chip key={m.maker.id} label={m.maker.businessName} selected={picked.includes(m.maker.id)} onPress={() => setPicked(picked.includes(m.maker.id) ? picked.filter((x) => x !== m.maker.id) : [...picked, m.maker.id].slice(-3))} />)}
            </View>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 8 }}>
            <View style={{ width: 116, gap: 0, paddingTop: 92 }}>
              {rows.map((r) => <Text key={r.label} role={r.strong ? 'titleSmall' : 'bodySmall'} color={r.strong ? 'onSurface' : 'onSurfaceVariant'} style={{ height: 32 }} numberOfLines={1}>{r.label}</Text>)}
            </View>
            {compare.map((m) => {
              const isBest = best?.maker.id === m.maker.id;
              const incomplete = m.flags.filter((f) => f.kind === 'incomplete');
              return (
                <View key={m.maker.id} style={{ width: 168, borderRadius: radius.lg, padding: 10, backgroundColor: isBest ? colors.secondaryContainer : colors.surfaceContainerLow, borderWidth: isBest ? 2 : 0, borderColor: colors.secondary }}>
                  <View style={{ height: 82, gap: 3 }}>
                    {isBest ? <Badge label="Best fit" icon="star" tone="spark" filledIcon /> : null}
                    <Text role="titleSmall" numberOfLines={1}>{m.maker.businessName}</Text>
                    <Text role="labelSmall" color="onSurfaceVariant" numberOfLines={1}>{m.maker.city}</Text>
                    <TrustChip kind={m.bm.reason === 'network_vouch' || m.bm.reason === 'direct_reorder' ? 'network' : m.bm.reason === 'friend_of_circle' ? 'friends' : 'verified'} compact />
                  </View>
                  {rows.map((r) => <Mono key={r.label} size={r.strong ? 'monoMedium' : 'monoSmall'} style={{ height: 32, textAlignVertical: 'center' }}>{r.get(m)}</Mono>)}
                  {incomplete.length ? <Badge label="Incomplete" icon="warning" tone="error" /> : null}
                  {m.flags.map((f) => <Text key={f.message} role="labelSmall" color={f.kind === 'incomplete' ? 'error' : 'tertiary'}>• {f.message}</Text>)}
                  <Text role="labelSmall" color="onSurfaceVariant" numberOfLines={3}>Includes: {m.quote!.inclusions.join(', ')}</Text>
                  {m.quote!.exclusions.length ? <Text role="labelSmall" color="onSurfaceVariant" numberOfLines={2}>Not included: {m.quote!.exclusions.join(', ')}</Text> : null}
                  {!data.order ? (
                    <View style={{ gap: 6, marginTop: 8 }}>
                      <Button label="Book this quote" variant={isBest ? 'filled' : 'tonal'} size="md" fullWidth commits disabled={!!incomplete.length || m.flags.some((f) => f.message.includes('expired'))}
                        onPress={() => router.push({ pathname: '/pay/[quoteId]', params: { quoteId: m.quote!.id } })} />
                      <Button label="Ask a question" variant="text" size="sm" onPress={() => chat.mutate(m.maker.id, { onSuccess: (cid) => router.push({ pathname: '/chat/[id]', params: { id: cid } }), onError: err })} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
          {best && !data.order ? (
            <Card>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="star" color="tertiary" filled /><Text role="titleSmall">Why {best.maker.businessName} is the best fit</Text></View>
              <Text role="bodySmall">{[best.bm.reasonDetail, best.flags.length ? null : 'Its quote matches your brief line for line', `landed ${formatINR(best.quote!.landedPerPiecePaise)} a piece`].filter(Boolean).join('. ')}. Not always the cheapest: trust and fit come first.</Text>
            </Card>
          ) : null}
          {!data.order ? <Text role="bodySmall" color="onSurfaceVariant">None fit? Change the brief and send it again, or ask your circle about these makers.</Text> : null}
        </>
      ) : null}
      {!data.makers.length && !data.order ? <EmptyState pose={null} compact title="No makers on this brief" body="Every maker passed or was removed. Edit the brief and send it again." /> : null}
    </Screen>
  );
}

