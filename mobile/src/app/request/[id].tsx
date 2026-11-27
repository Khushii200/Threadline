import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { askQuestion, declineRequest, getRequest, markRequestOpened } from '@/data/api/maker';
import { errorMessage, useAction } from '@/data/hooks';
import { goBackOr } from '@/lib/deeplink';
import { formatINR } from '@/domain/money';
import { ordinal } from '@/domain/quotes';
import { formatDate, timeLeft } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Avatar, BottomSheet, Button, Card, ChipGroup, ErrorState, Icon, KeyValue, Notice, Screen, SectionHeader, SkeletonCard, Swatch, Text, TextField, TopBar, useToast } from '@/ui';

const DECLINE = ['No capacity this month', 'Not my craft', 'Quantity too small', 'Deadline too tight', 'Budget too low', 'Other'];

/** Request card (IA Partner 1): everything needed to quote, and why it reached you. */
export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['request', id], queryFn: () => getRequest(id) });
  const opened = useAction(markRequestOpened);
  const ask = useAction(({ t }: { t: string }) => askQuestion(id, t));
  const decline = useAction(({ r }: { r: string }) => declineRequest(id, r));
  const [sheet, setSheet] = useState<null | 'ask' | 'decline'>(null);
  const [text, setText] = useState('');
  const [reason, setReason] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  useEffect(() => { if (q.data?.bm.status === 'sent') opened.mutate(id); }, [q.data?.bm.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <Screen name="request" header={<TopBar />}><SkeletonCard lines={5} /></Screen>;
  if (q.isError || !q.data) return <Screen name="request" header={<TopBar />}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const r = q.data;
  const b = r.brief;
  const open = ['sent', 'quoting', 'quotes_ready'].includes(b.status) && !r.order;
  const refs = r.attachments.filter((a) => a.kind !== 'tech_pack');
  const pack = r.attachments.find((a) => a.kind === 'tech_pack');

  return (
    <Screen name="request" header={<TopBar title={b.title} subtitle={b.parentOrderId ? 'Reorder' : 'New request'} />}
      footer={open ? (
        <>
          <Button label={r.myQuote ? 'Change my quote' : 'Quote'} size="lg" commits icon="request_quote" onPress={() => router.push({ pathname: '/quote/[briefId]', params: { briefId: b.id } })} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {b.targetPricePaise && !r.myQuote ? <View style={{ flex: 1 }}><Button label="Accept at budget" variant="tonal" fullWidth onPress={() => router.push({ pathname: '/quote/[briefId]', params: { briefId: b.id, budget: '1' } })} /></View> : null}
            <View style={{ flex: 1 }}><Button label="Ask" variant="outlined" fullWidth icon="chat" onPress={() => { setText(''); setError(undefined); setSheet('ask'); }} /></View>
            {!r.myQuote ? <View style={{ flex: 1 }}><Button label="Decline" variant="text" fullWidth onPress={() => setSheet('decline')} /></View> : null}
          </View>
        </>
      ) : r.order ? <Button label={`Open order ${r.order.code}`} size="lg" onPress={() => router.push({ pathname: '/order/[id]', params: { id: r.order!.id } })} /> : undefined}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Avatar name={r.designer.name} />
        <View style={{ flex: 1 }}>
          <Text role="titleSmall">{r.designer.name}{r.designer.detail ? `, ${r.designer.detail}` : ''}</Text>
          {r.connection ? <Text role="bodySmall" color="secondary">{r.connection}</Text> : <Text role="bodySmall" color="onSurfaceVariant">New to you</Text>}
        </View>
      </View>

      {b.deadline && open ? <Notice tone="info" icon="schedule">{`Needed by ${formatDate(b.deadline)} (${timeLeft(b.deadline)} away). Reply within a day to rank higher.`}</Notice> : null}
      {r.position ? <Notice tone="info" icon="info" title="Not chosen this time">{`Your quote was ${ordinal(r.position.rank)} lowest of ${r.position.of}. Designers often weigh trust and timing, not only price.`}</Notice> : null}

      {refs.length ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {refs.slice(0, 3).map((a) => <Image key={a.id} source={{ uri: a.uri }} style={{ flex: 1, height: 110, borderRadius: radius.md }} accessibilityLabel={a.name} />)}
        </View>
      ) : <Swatch tone="#E9DCC0" seed={b.id} height={100} label="No reference photo" />}

      <Card>
        <KeyValue k="Quantity" v={`${b.quantity} pcs`} mono strong />
        {Object.keys(b.sizes).length ? <KeyValue k="Sizes" v={Object.entries(b.sizes).map(([k, v]) => `${k} ${v}`).join(' · ')} mono /> : null}
        <KeyValue k="Her budget" v={b.targetPricePaise ? `${formatINR(b.targetPricePaise)}/pc` : 'Not given'} mono />
        <KeyValue k="Needed by" v={b.deadline ? formatDate(b.deadline) : 'Flexible'} />
        <KeyValue k="Fabric" v={b.fabricSupply === 'designer' ? 'She supplies it' : b.fabricSupply === 'maker_on_spec' ? 'You source it to spec' : 'You source it (help needed)'} />
        {b.spec.fabric ? <KeyValue k="Fabric spec" v={b.spec.fabric} /> : null}
        {b.spec.print ? <KeyValue k="Print or finish" v={`${b.spec.print}${b.spec.colours ? ` · ${b.spec.colours} colours` : ''}`} /> : null}
        <KeyValue k="Product" v={`${b.productType} · ${b.category}`} />
        <KeyValue k="Deliver to" v={b.deliverCity ?? '—'} />
      </Card>
      {b.description || b.spec.notes ? <Text role="bodyMedium">{[b.description, b.spec.notes].filter(Boolean).join('\n')}</Text> : null}
      {pack ? <Notice tone="info" icon="description" title="Tech pack attached">{pack.name}</Notice> : null}
      {r.parentQuote ? <Notice tone="success" icon="restart_alt" title="Reorder">{`Last time you quoted ${formatINR(r.parentQuote.pricePerPiecePaise)}/pc (${formatINR(r.parentQuote.landedPerPiecePaise)} landed). Hold that price or send a new quote.`}</Notice> : null}

      <SectionHeader title="Why this reached you" />
      {r.why.map((w) => <View key={w} style={{ flexDirection: 'row', gap: 8 }}><Icon name="check" size={18} color="secondary" /><Text role="bodyMedium" style={{ flex: 1 }}>{w}</Text></View>)}

      {r.questions.length ? (
        <>
          <SectionHeader title="Your questions" />
          {r.questions.map((x) => (
            <View key={x.id} style={{ gap: 2, padding: 12, borderRadius: radius.md, backgroundColor: colors.surfaceContainerLow }}>
              <Text role="bodyMedium">“{x.question}”</Text>
              <Text role="bodySmall" color={x.answer ? 'onSurface' : 'onSurfaceVariant'}>{x.answer ? `${r.designer.name}: ${x.answer}` : 'Waiting for an answer'}</Text>
            </View>
          ))}
        </>
      ) : null}

      {r.myQuote ? (
        <Card tone="secondaryContainer">
          <Text role="titleSmall" color="onSecondaryContainer">Your quote</Text>
          <KeyValue k="Price per piece" v={formatINR(r.myQuote.pricePerPiecePaise)} mono />
          <KeyValue k="You receive, in full" v={formatINR(r.myQuote.totalPaise)} mono strong />
          <Text role="bodySmall" color="onSecondaryContainer">Landed {formatINR(r.myQuote.landedPerPiecePaise)}/pc · {r.myQuote.leadTimeDays} days · valid to {formatDate(r.myQuote.validUntil)}</Text>
        </Card>
      ) : null}
      <Text role="bodySmall" color="onSurfaceVariant">If you decline, the designer is never told. Quotes stay valid for {r.settings.quoteValidityDays} days.</Text>

      <BottomSheet visible={sheet === 'ask'} onClose={() => setSheet(null)} title="Ask before quoting" footer={
        <Button label="Send question" size="lg" loading={ask.isPending} onPress={() => ask.mutate({ t: text }, { onSuccess: () => { setSheet(null); toast.show('Question sent. You will see her answer here.'); }, onError: (e) => setError(errorMessage(e)) })} />
      }>
        <TextField label="Your question" multiline value={text} onChangeText={(t) => { setText(t); setError(undefined); }} error={error} placeholder="e.g. Will the fabric come pre-washed?" />
      </BottomSheet>
      <BottomSheet visible={sheet === 'decline'} onClose={() => setSheet(null)} title="Decline this request" footer={
        <Button label="Decline" variant="danger" size="lg" loading={decline.isPending} disabled={!reason.length} onPress={() => decline.mutate({ r: reason[0] }, { onSuccess: () => { setSheet(null); toast.show('Declined. The designer is not told.'); goBackOr('/(maker)/requests'); }, onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) })} />
      }>
        <Text role="bodyMedium" color="onSurfaceVariant">The designer never sees declines. This only helps us send you better-fitting requests.</Text>
        <ChipGroup options={DECLINE} value={reason} onChange={(v) => setReason(v.slice(-1))} multi={false} />
      </BottomSheet>
    </Screen>
  );
}
