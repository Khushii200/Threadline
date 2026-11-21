import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { bookAndPay, bookingPreview } from '@/data/api/orders';
import { errorMessage, useAction } from '@/data/hooks';
import { formatINR } from '@/domain/money';
import { formatDate } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Button, Card, Divider, ErrorState, Icon, KeyValue, Notice, RadioRow, Screen, SectionHeader, SkeletonCard, SwitchRow, Text, TextField, TopBar, useToast } from '@/ui';

const RULE_COPY = {
  first_order_waived: 'Waived on your first order',
  standard: 'Standard platform fee',
  repeat: 'Lower fee: repeat order with a maker you know',
  managed: 'Managed order fee',
  trial_sample: 'No fee on a trial sample',
} as const;

/** Book and pay (IA flow 08). Plain on purpose: no peacock on money screens. */
export default function Pay() {
  const { quoteId } = useLocalSearchParams<{ quoteId: string }>();
  const { colors } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['booking', quoteId], queryFn: () => bookingPreview(quoteId) });
  const pay = useAction((v: Parameters<typeof bookAndPay>[1]) => bookAndPay(quoteId, v));
  const [advance, setAdvance] = useState(true);
  const [method, setMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [upi, setUpi] = useState('');
  const [gstin, setGstin] = useState('');
  const [error, setError] = useState<string>();
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});

  if (q.isLoading) return <Screen name="pay" header={<TopBar title="Book and pay" />}><SkeletonCard lines={6} /></Screen>;
  if (q.isError || !q.data) return <Screen name="pay" header={<TopBar title="Book and pay" />}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const p = q.data;
  const s = p.schedule(advance);
  const blocked = p.flags.find((f) => f.kind === 'incomplete' || f.message.includes('expired'));

  const submit = () => {
    setError(undefined); setFieldErr({});
    if (method === 'upi' && !/^[\w.-]{2,}@[a-z]{2,}$/i.test(upi.trim())) return setFieldErr({ upi: 'Enter a UPI ID like name@okbank.' });
    pay.mutate({ advanceApproved: advance, method, upiId: upi.trim(), gstin: gstin.trim().toUpperCase() || undefined }, {
      onSuccess: (orderId) => { toast.show('Paid and protected (test). The maker has been asked to confirm.'); router.replace({ pathname: '/order/[id]', params: { id: orderId } }); },
      onError: (e) => { const m = errorMessage(e); if (/GSTIN/.test(m)) setFieldErr({ gstin: m }); else setError(m); },
    });
  };

  return (
    <Screen name="pay" header={<TopBar title={`Book ${p.maker.businessName}`} subtitle={`${p.brief.title} · ${p.quote.quantity} pcs`} />}
      footer={<>
        {error ? <Notice tone="error" icon="error" title="Payment did not go through">{error}</Notice> : null}
        <Button label={`Pay ${formatINR(p.fees.designerPaysPaise)} and book`} size="lg" commits loading={pay.isPending} disabled={!!blocked} onPress={submit} />
        <Text role="bodySmall" color="onSurfaceVariant" align="center">Nothing reaches the maker until they confirm the order.</Text>
      </>}>
      <Notice tone="test" title="Test payment">No real money moves in this build. A UPI ID starting with “fail” simulates a declined payment.</Notice>
      {blocked ? <Notice tone="error" icon="error">{`This quote cannot be booked: ${blocked.message}.`}</Notice> : null}
      <Card>
        <Text role="titleSmall">Order summary</Text>
        <KeyValue k="Price per piece" v={formatINR(p.quote.pricePerPiecePaise)} mono />
        <KeyValue k={`Production · ${p.quote.quantity} pcs`} v={formatINR(p.totals.productionPaise)} mono />
        {p.quote.fabricCostPaise ? <KeyValue k="Fabric" v={formatINR(p.quote.fabricCostPaise)} mono /> : null}
        {p.quote.sampleCostPaise ? <KeyValue k="Sample" v={formatINR(p.quote.sampleCostPaise)} mono /> : null}
        {p.quote.deliveryCostPaise ? <KeyValue k="Delivery" v={formatINR(p.quote.deliveryCostPaise)} mono /> : null}
        {p.totals.otherPaise ? <KeyValue k="Other charges" v={formatINR(p.totals.otherPaise)} mono /> : null}
        <KeyValue k={`GST (${p.quote.gstRatePct}%, as quoted)`} v={formatINR(p.totals.gstPaise)} mono />
        <Divider />
        <KeyValue k={`${p.maker.businessName} receives, in full`} v={formatINR(p.fees.makerReceivesPaise)} mono strong />
        <KeyValue k="Threadline platform fee" helper={`${RULE_COPY[p.fees.rule]}. Paid by you, never taken from the maker.${p.fees.isPlaceholder && p.fees.feePaise ? ` The fee level is not decided yet; ${p.fees.feePct}% is a test value.` : ''}`} v={formatINR(p.fees.feePaise)} mono />
        {p.fees.gstOnFeePaise ? <KeyValue k="GST on the fee" v={formatINR(p.fees.gstOnFeePaise)} mono /> : null}
        <Divider />
        <KeyValue k="You pay" v={formatINR(p.fees.designerPaysPaise)} mono strong />
        <Text role="bodySmall" color="onSurfaceVariant">Includes: {p.quote.inclusions.join(', ')}.{p.quote.exclusions.length ? ` Not included: ${p.quote.exclusions.join(', ')}.` : ''}</Text>
      </Card>

      <SectionHeader title="When the maker gets paid" />
      <SwitchRow label={`Approve a ${p.split.advancePct}% advance for material`} helper={`Released when ${p.maker.businessName} confirms, so they can buy dyes and trims. Off: it moves to the sample stage.`} value={advance} onValueChange={setAdvance} />
      <View style={{ gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.surfaceContainerLow }}>
        <KeyValue k="Maker confirms" v={formatINR(s.advance)} mono />
        <KeyValue k="Sample approved" v={formatINR(s.sample)} mono />
        <KeyValue k="Delivery accepted" helper="Or when the inspection window ends with no complaint" v={formatINR(s.delivery)} mono />
        <Text role="labelSmall" color="outline">The split between stages is a working assumption and can change.</Text>
      </View>

      <SectionHeader title="How your money is protected" />
      {[
        'Held by a licensed payment partner, not in Threadline’s own account. (Partner to be confirmed; test mode here.)',
        `${p.maker.businessName} confirms within ${p.settings.makerConfirmHours} hours. If not, you get a full refund and see your next best quotes.`,
        'The balance is released only when you accept delivery, or when the inspection window ends with no complaint.',
      ].map((t) => <View key={t} style={{ flexDirection: 'row', gap: 8 }}><Icon name="shield" size={18} color="secondary" /><Text role="bodySmall" style={{ flex: 1 }}>{t}</Text></View>)}

      <SectionHeader title="Pay into protected payment" />
      <RadioRow label="UPI" selected={method === 'upi'} onPress={() => setMethod('upi')} icon="qr_code_2" />
      {method === 'upi' ? <TextField label="UPI ID" value={upi} onChangeText={(t) => { setUpi(t); setFieldErr({}); }} autoCapitalize="none" placeholder="name@okbank" error={fieldErr.upi} /> : null}
      <RadioRow label="Card" helper="Test mode: no card details are collected." selected={method === 'card'} onPress={() => setMethod('card')} icon="payments" />
      <RadioRow label="Net banking" helper="Test mode: no bank login." selected={method === 'netbanking'} onPress={() => setMethod('netbanking')} icon="account_balance" />
      <TextField label="GSTIN" optional value={gstin} onChangeText={(t) => { setGstin(t.toUpperCase()); setFieldErr({}); }} autoCapitalize="characters" mono error={fieldErr.gstin} helper={p.designer.gstin ? `Saved: ${p.designer.gstin}` : 'Asked once, at your first payment. Add it for a GST invoice.'} />
      <Text role="bodySmall" color="onSurfaceVariant">Quote valid until {formatDate(p.quote.validUntil)}. Due about {formatDate(new Date(Date.now() + (p.quote.leadTimeDays + 2) * 86400000).toISOString())}.</Text>
    </Screen>
  );
}
