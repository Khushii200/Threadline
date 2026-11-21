import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { reorderDraft, sendReorder } from '@/data/api/orders';
import { errorMessage, useAction } from '@/data/hooks';
import { formatINR } from '@/domain/money';
import { formatDate } from '@/lib/format';
import { Button, Card, ChipGroup, ErrorState, KeyValue, Notice, Screen, SectionHeader, SkeletonCard, Stepper, Text, TextField, TopBar, useToast } from '@/ui';

const WEEKS = [3, 4, 6, 8];

/** One-tap reorder (IA flow 15): brief prefilled from the last order, sent straight to that maker. */
export default function Reorder() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const toast = useToast();
  const q = useQuery({ queryKey: ['reorder', orderId], queryFn: () => reorderDraft(orderId) });
  const send = useAction((v: { quantity: number; deadline?: string; note?: string }) => sendReorder(orderId, v));
  const [qty, setQty] = useState<number | null>(null);
  const [weeks, setWeeks] = useState<number | null>(null);
  const [note, setNote] = useState('');
  if (q.isLoading) return <Screen name="reorder" header={<TopBar title="Reorder" />}><SkeletonCard lines={5} /></Screen>;
  if (q.isError || !q.data) return <Screen name="reorder" header={<TopBar title="Reorder" />}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const d = q.data;
  const quantity = qty ?? d.order.quantity;
  const estimate = d.quote.landedPerPiecePaise * quantity;
  const deadline = weeks ? new Date(Date.now() + weeks * 7 * 86400000).toISOString() : undefined;
  return (
    <Screen name="reorder" header={<TopBar title={`Reorder ${d.brief.title.toLowerCase()}`} subtitle={`From ${d.order.code} · ${d.maker.businessName}`} />}
      footer={<Button label={`Send to ${d.maker.businessName}`} size="lg" commits loading={send.isPending}
        onPress={() => send.mutate({ quantity, deadline, note: note || undefined }, { onSuccess: (bid) => { toast.show(`Sent straight to ${d.maker.businessName}. Their quote opens a new Order Thread.`); router.replace({ pathname: '/brief/[id]', params: { id: bid } }); }, onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) })} />}>
      <Text role="bodyMedium" color="onSurfaceVariant">Everything is filled in from last time. Change only what is different.</Text>
      <SectionHeader title="What changes" />
      <Text role="labelLarge">Quantity</Text>
      <Stepper label="Quantity" value={quantity} onChange={setQty} step={10} min={1} />
      <Text role="labelLarge">Needed by</Text>
      <ChipGroup options={WEEKS.map((w) => ({ key: String(w), label: `${w} weeks` }))} value={weeks ? [String(weeks)] : []} onChange={(v) => setWeeks(Number(v[v.length - 1]) || null)} multi={false} />
      {d.tookDays ? <Text role="bodySmall" color="onSurfaceVariant">{`Last time took ${d.tookDays} days.`}</Text> : null}
      <TextField label="Anything different this time?" optional multiline value={note} onChangeText={setNote} />
      <SectionHeader title="Staying the same" />
      <Card>
        <KeyValue k="Product" v={`${d.brief.productType} · ${d.brief.category}`} />
        <KeyValue k="Fabric" v={d.brief.spec.fabric ?? (d.brief.fabricSupply === 'designer' ? 'You supply it' : 'Maker sources it')} />
        {d.brief.spec.print ? <KeyValue k="Print" v={d.brief.spec.print} /> : null}
        <KeyValue k="Deliver to" v={d.brief.deliverCity ?? '—'} />
      </Card>
      {d.notes.map((n) => <Notice key={n.id} tone="info" icon="edit" title="From your notes on the last order">{`“${n.body}” This note goes to ${d.maker.businessName} with the reorder.`}</Notice>)}
      <SectionHeader title="Estimate" />
      <Card>
        <KeyValue k={`${quantity} pcs at last price, landed ${formatINR(d.quote.landedPerPiecePaise)}/pc`} v={formatINR(estimate)} mono />
        <KeyValue k="Threadline fee, reorder" helper={d.repeatFee.isPlaceholder ? 'Lower than the standard fee. Level not decided yet; test value shown.' : 'Lower than the standard fee.'} v={`${d.repeatFee.feePct}%`} mono />
        <Text role="bodySmall" color="onSurfaceVariant">{`${d.maker.businessName} confirms the price. They can hold it or send a new quote, and you approve before paying. Last ordered ${formatDate(d.order.createdAt)}.`}</Text>
      </Card>
      <Text role="bodySmall" color="onSurfaceVariant">Why reorders cost less: the finding, vouching and sampling is already done, so the fee drops.</Text>
    </Screen>
  );
}
