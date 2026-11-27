import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { budgetQuoteDraft, getRequest, submitQuote } from '@/data/api/maker';
import { errorMessage, useAction } from '@/data/hooks';
import { goBackOr } from '@/lib/deeplink';
import { formatINR, rupees } from '@/domain/money';
import { quoteTotals, STANDARD_INCLUSIONS } from '@/domain/quotes';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Button, CheckRow, ChipGroup, Divider, ErrorState, KeyValue, Notice, Screen, SectionHeader, SkeletonCard, Text, TextField, TopBar, useToast } from '@/ui';

/** Structured quote (IA Partner 2): fixed inclusions so designers compare like for like. Plain: no peacock on money screens. */
export default function QuoteBuilder() {
  const { briefId, budget } = useLocalSearchParams<{ briefId: string; budget?: string }>();
  const { colors } = useTheme();
  const toast = useToast();
  const req = useQuery({ queryKey: ['request', briefId], queryFn: () => getRequest(briefId) });
  const draft = useQuery({ queryKey: ['budget-draft', briefId], queryFn: () => budgetQuoteDraft(briefId), enabled: budget === '1' });
  const send = useAction((v: Parameters<typeof submitQuote>[1]) => submitQuote(briefId, v));
  const [f, setF] = useState({ price: '', fabric: '', sample: '', delivery: '', gst: '5', moq: '', lead: '', note: '', other: [] as { label: string; amount: string }[], inc: [] as string[], loaded: false });
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (f.loaded || !req.data) return;
    const r = req.data;
    const src = budget === '1' ? draft.data?.draft : r.myQuote ?? r.parentQuote;
    if (budget === '1' && !draft.data) return;
    const sourcing = r.brief.fabricSupply !== 'designer';
    setF({
      price: src ? String(src.pricePerPiecePaise / 100) : '', fabric: src?.fabricCostPaise ? String(src.fabricCostPaise / 100) : '', sample: src?.sampleCostPaise ? String(src.sampleCostPaise / 100) : '',
      delivery: src?.deliveryCostPaise ? String(src.deliveryCostPaise / 100) : '', gst: String(src?.gstRatePct ?? 5), moq: String(src?.moq ?? r.maker.moq ?? ''), lead: String(src?.leadTimeDays ?? r.maker.leadTimeDays ?? ''),
      note: '', other: (src?.otherCharges ?? []).map((o) => ({ label: o.label, amount: String(o.amountPaise / 100) })),
      inc: src?.inclusions ?? STANDARD_INCLUSIONS.filter((i) => (sourcing || i !== 'Fabric') && i !== 'Stitching'), loaded: true,
    });
  }, [req.data, draft.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = (s: string) => (s.trim() ? Math.max(0, Number(s.replace(/[^\d.]/g, '')) || 0) : 0);
  const lines = useMemo(() => ({
    pricePerPiecePaise: rupees(n(f.price)), fabricCostPaise: rupees(n(f.fabric)), sampleCostPaise: rupees(n(f.sample)), deliveryCostPaise: rupees(n(f.delivery)),
    otherCharges: f.other.filter((o) => o.label.trim() && n(o.amount)).map((o) => ({ label: o.label.trim(), amountPaise: rupees(n(o.amount)) })), gstRatePct: n(f.gst),
  }), [f]);

  if (req.isLoading || (budget === '1' && draft.isLoading)) return <Screen name="quote" header={<TopBar title="Your quote" />}><SkeletonCard lines={6} /></Screen>;
  if (req.isError || !req.data) return <Screen name="quote" header={<TopBar title="Your quote" />}><ErrorState body={errorMessage(req.error)} onRetry={() => req.refetch()} /></Screen>;
  const r = req.data;
  const qty = r.brief.quantity;
  const t = quoteTotals(lines, qty);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((s) => ({ ...s, [k]: v })); setError(undefined); };
  const exclusions = STANDARD_INCLUSIONS.filter((i) => !f.inc.includes(i));
  const fabricNeeded = r.brief.fabricSupply !== 'designer' && !f.inc.includes('Fabric') && !n(f.fabric);

  const submit = () => {
    if (!n(f.price)) return setError('Enter your price per piece.');
    if (!n(f.lead)) return setError('Enter how many days you need.');
    if (fabricNeeded) return setError('She needs you to source fabric: tick “Fabric” as included, or price it.');
    send.mutate({ ...lines, inclusions: f.inc, exclusions, moq: Math.max(1, n(f.moq)), leadTimeDays: n(f.lead), quantity: qty, note: f.note || undefined }, {
      onSuccess: () => { toast.show(`Quote sent to ${r.designer.name}. If she books, confirm within ${r.settings.makerConfirmHours} hours.`); goBackOr({ pathname: '/request/[id]', params: { id: briefId } }); },
      onError: (e) => setError(errorMessage(e)),
    });
  };

  return (
    <Screen name="quote" header={<TopBar title="Your quote" subtitle={`${r.brief.title} · ${qty} pcs`} />}
      footer={<>
        {error ? <Notice tone="error" icon="error">{error}</Notice> : null}
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text role="bodyMedium" style={{ flex: 1 }}>You receive, in full</Text>
          <Text role="monoLarge">{formatINR(t.totalPaise)}</Text>
        </View>
        <Button label="Send quote" size="lg" commits loading={send.isPending} onPress={submit} />
      </>}>
      <Text role="bodyMedium" color="onSurfaceVariant">Every maker fills the same boxes, so the designer compares like for like. The designer pays Threadline’s fee, not you.</Text>
      {budget === '1' ? <Notice tone="info" icon="sell" title="Filled in at her budget">{`Landed price ≈ ${formatINR(r.brief.targetPricePaise ?? 0)}/pc. Check every line before you send.`}</Notice> : null}
      {r.myQuote ? <Notice tone="info">Sending replaces your earlier quote. The designer sees the latest one.</Notice> : null}

      <SectionHeader title="Price" />
      <TextField label="Price per piece" prefix="₹" mono keyboardType="numeric" value={f.price} onChangeText={(v) => set('price', v)} helper={`Production or job work, for ${qty} pieces.`} />
      {r.brief.fabricSupply !== 'designer' ? <TextField label="Fabric, total" prefix="₹" mono keyboardType="numeric" value={f.fabric} onChangeText={(v) => set('fabric', v)} helper="Leave empty if fabric is included in your price per piece (tick it below)." /> : null}
      <TextField label="Pre-production sample" prefix="₹" mono keyboardType="numeric" value={f.sample} onChangeText={(v) => set('sample', v)} placeholder="0 if included" />
      <TextField label="Delivery to designer" prefix="₹" mono keyboardType="numeric" value={f.delivery} onChangeText={(v) => set('delivery', v)} placeholder="0 if included" />
      {f.other.map((o, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <TextField label="Other charge" value={o.label} onChangeText={(v) => set('other', f.other.map((x, j) => (j === i ? { ...x, label: v } : x)))} containerStyle={{ flex: 2 }} placeholder="e.g. Block carving" />
          <TextField label="Amount" prefix="₹" mono keyboardType="numeric" value={o.amount} onChangeText={(v) => set('other', f.other.map((x, j) => (j === i ? { ...x, amount: v } : x)))} containerStyle={{ flex: 1 }} />
          <Button label="Remove" variant="text" size="sm" onPress={() => set('other', f.other.filter((_, j) => j !== i))} />
        </View>
      ))}
      {f.other.length < 3 ? <Button label="Add another charge" variant="text" size="sm" icon="add" onPress={() => set('other', [...f.other, { label: '', amount: '' }])} /> : null}
      <Text role="labelLarge">GST</Text>
      <ChipGroup options={[{ key: '0', label: '0%' }, { key: '5', label: '5%' }, { key: '12', label: '12%' }, { key: '18', label: '18%' }]} value={[f.gst]} onChange={(v) => set('gst', v[v.length - 1] ?? '5')} multi={false} />

      <SectionHeader title="What your price includes" subtitle="Unticked lines are shown to the designer as not included." />
      {STANDARD_INCLUSIONS.map((i) => <CheckRow key={i} label={i} checked={f.inc.includes(i)} onPress={() => set('inc', f.inc.includes(i) ? f.inc.filter((x) => x !== i) : [...f.inc, i])} />)}

      <SectionHeader title="Terms" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextField label="Days to complete" mono keyboardType="number-pad" value={f.lead} onChangeText={(v) => set('lead', v)} suffix="days" containerStyle={{ flex: 1 }} />
        <TextField label="Your minimum" mono keyboardType="number-pad" value={f.moq} onChangeText={(v) => set('moq', v)} suffix="pcs" containerStyle={{ flex: 1 }} />
      </View>
      <TextField label="Note for the designer" optional multiline value={f.note} onChangeText={(v) => set('note', v)} placeholder="e.g. Two-colour prints need a day of drying per colour." />

      <View style={{ gap: 6, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow }}>
        <KeyValue k={`Production · ${qty} × ${formatINR(lines.pricePerPiecePaise)}`} v={formatINR(t.productionPaise)} mono />
        {lines.fabricCostPaise ? <KeyValue k="Fabric" v={formatINR(lines.fabricCostPaise)} mono /> : null}
        {lines.sampleCostPaise ? <KeyValue k="Sample" v={formatINR(lines.sampleCostPaise)} mono /> : null}
        {lines.deliveryCostPaise ? <KeyValue k="Delivery" v={formatINR(lines.deliveryCostPaise)} mono /> : null}
        {t.otherPaise ? <KeyValue k="Other" v={formatINR(t.otherPaise)} mono /> : null}
        <KeyValue k={`GST ${lines.gstRatePct}%`} v={formatINR(t.gstPaise)} mono />
        <Divider />
        <KeyValue k="Total · you receive this in full" v={formatINR(t.totalPaise)} mono strong />
        <KeyValue k="Landed per piece (what the designer compares)" v={formatINR(t.landedPerPiecePaise)} mono />
        {r.brief.targetPricePaise ? <Text role="bodySmall" color={t.landedPerPiecePaise > r.brief.targetPricePaise ? 'tertiary' : 'onSurfaceVariant'}>Her budget is {formatINR(r.brief.targetPricePaise)}/pc{t.landedPerPiecePaise > r.brief.targetPricePaise ? `; you are ${formatINR(t.landedPerPiecePaise - r.brief.targetPricePaise)} above it.` : '.'}</Text> : null}
        <Text role="bodySmall" color="onSurfaceVariant">Valid for {r.settings.quoteValidityDays} days. Once sent, a quote cannot be edited; sending a new one replaces it.</Text>
      </View>
    </Screen>
  );
}
