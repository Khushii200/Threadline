import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { makerPayments, setPayoutAccount } from '@/data/api/maker';
import { errorMessage, useAction } from '@/data/hooks';
import { formatINR } from '@/domain/money';
import { AppHeader } from '@/features/shell/AppHeader';
import { formatDate } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Badge, BottomSheet, Button, Card, Chip, EmptyState, ErrorState, KeyValue, ListRow, Mono, Notice, OtpInput, Screen, SectionHeader, Segmented, SkeletonCard, Text, TextField, useToast } from '@/ui';

const TXN_LABEL: Record<string, string> = {
  hold: 'Paid into protected payment', release_advance: 'Advance released', release_sample: 'Sample payment released', release_delivery: 'Balance released',
  release_prorata: 'Released for accepted pieces', freeze: 'Held for a problem', unfreeze: 'Problem sorted', refund: 'Refunded to designer', change_topup: 'Change approved', adjustment: 'Adjustment',
};

/** Payments (IA Partner 4): you always receive your full quote, in stages tied to milestones. Plain: no peacock. */
export default function MakerPaymentsTab() {
  const { colors } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['maker-payments'], queryFn: makerPayments });
  const change = useAction(({ v, otp }: { v: Parameters<typeof setPayoutAccount>[0]; otp: string }) => setPayoutAccount(v, otp));
  const [view, setView] = useState<'payouts' | 'all'>('payouts');
  const [sheet, setSheet] = useState(false);
  const [pay, setPay] = useState({ method: 'upi' as 'upi' | 'bank', upiId: '', accountNumber: '', ifsc: '', name: '' });
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string>();

  if (q.isLoading) return <Screen name="maker-payments" header={<AppHeader title="Payments" />}><SkeletonCard lines={4} /><SkeletonCard /></Screen>;
  if (q.isError || !q.data) return <Screen name="maker-payments" header={<AppHeader title="Payments" />}><ErrorState onRetry={() => q.refetch()} /></Screen>;
  const p = q.data;
  const t = p.totals;

  const statement = async () => {
    const month = new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    const lines = p.transactions.filter((x) => new Date(x.txn.createdAt).getMonth() === new Date().getMonth()).map((x) => `${formatDate(x.txn.createdAt)}  ${x.order.code}  ${TXN_LABEL[x.txn.type] ?? x.txn.type}  ${formatINR(x.txn.amountPaise)}`);
    try {
      await Share.share({ message: [`Threadline statement · ${month} (test data)`, `Earned: ${formatINR(t.earned)}`, ...lines].join('\n') });
    } catch { toast.show('Could not open sharing on this device.', { kind: 'error' }); }
  };

  return (
    <Screen name="maker-payments" header={<AppHeader title="Payments" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Notice tone="test">Test payouts. No real money moves in this build.</Notice>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {([['Earned', t.earned], ['On the way to you', t.onTheWay], ['Still to come on orders', t.balanceDue], ['Advances received', t.advanceReceived]] as const).map(([l, v]) => (
          <View key={l} style={{ width: '48.5%', padding: 14, borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow, gap: 4 }}>
            <Text role="bodySmall" color="onSurfaceVariant">{l}</Text>
            <Mono size="monoLarge">{formatINR(v)}</Mono>
          </View>
        ))}
      </View>
      {t.frozen ? <Notice tone="warning" icon="warning">{`${formatINR(t.frozen)} is held while a problem is sorted. The rest of those orders is already released.`}</Notice> : null}
      <Text role="bodySmall" color="onSurfaceVariant">You always receive your full quote. Threadline’s fee is paid by the designer, never taken from you. Money reaches you within {p.slaHours} hours of a release.</Text>

      {p.upcoming.length ? (
        <>
          <SectionHeader title="Coming next" />
          {p.upcoming.map((u) => <ListRow key={u.order.id} icon="package_2" title={`${u.brief.title} · ${formatINR(u.held)} held`} subtitle={`${u.order.code} · ${u.next}`} onPress={() => router.push({ pathname: '/order/[id]', params: { id: u.order.id } })} />)}
        </>
      ) : null}

      <Segmented value={view} onChange={setView} options={[{ key: 'payouts', label: 'Payouts' }, { key: 'all', label: 'All activity' }]} />
      {view === 'payouts' ? (
        p.payouts.length ? p.payouts.map(({ payout, order, txn, arrived }) => (
          <View key={payout.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 56 }}>
            <View style={{ flex: 1 }}>
              <Text role="bodyMedium">{txn ? TXN_LABEL[txn.type] : 'Payout'} · {order.code}</Text>
              <Text role="bodySmall" color="onSurfaceVariant">{arrived ? `Paid ${formatDate(payout.paidAt ?? payout.slaDueAt)}` : `Reaches you by ${formatDate(payout.slaDueAt)}`}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Mono>{formatINR(payout.amountPaise)}</Mono>
              <Badge label={arrived ? 'Paid' : 'On the way'} tone={arrived ? 'success' : 'neutral'} icon={arrived ? 'check' : 'schedule'} />
            </View>
          </View>
        )) : <EmptyState pose={null} compact title="No payouts yet" body="Your first payout arrives when you confirm a booked order with an advance." />
      ) : (
        p.transactions.map(({ txn, order }) => (
          <View key={txn.id} style={{ flexDirection: 'row', gap: 12, minHeight: 48, alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text role="bodyMedium">{TXN_LABEL[txn.type] ?? txn.type}</Text>
              <Text role="bodySmall" color="onSurfaceVariant">{order.code} · {formatDate(txn.createdAt)} · {txn.reason}</Text>
            </View>
            <Mono size="monoSmall">{formatINR(txn.amountPaise)}</Mono>
          </View>
        ))
      )}

      <SectionHeader title="Money goes to" />
      <Card>
        {p.account ? (
          <>
            <Text role="titleSmall">{p.account.method === 'upi' ? p.account.upiId : `Bank account ••${p.account.accountLast4} · ${p.account.ifsc}`}</Text>
            <Text role="bodySmall" color="onSurfaceVariant">{p.account.method === 'upi' ? 'UPI' : 'Bank'} in the name of {p.account.nameOnAccount}. {p.account.verified ? 'Matches your verified ID.' : p.account.nameMatch ? 'Waiting for our team to verify.' : 'Name does not match your profile; our team will check it.'}</Text>
          </>
        ) : <Text role="bodyMedium">No payout account yet.</Text>}
        <Button label={p.account ? 'Change account (needs a code)' : 'Add payout account'} variant="outlined" size="sm" onPress={() => { setOtp(''); setError(undefined); setSheet(true); }} />
      </Card>
      <ListRow icon="receipt_long" title="This month’s statement" subtitle="For your accountant or a loan application" onPress={statement} />

      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Where we pay you" footer={
        <Button label="Save" size="lg" commits loading={change.isPending} onPress={() => change.mutate({ v: pay.method === 'upi' ? { method: 'upi', upiId: pay.upiId, nameOnAccount: pay.name } : { method: 'bank', accountNumber: pay.accountNumber, ifsc: pay.ifsc, nameOnAccount: pay.name }, otp }, {
          onSuccess: () => { setSheet(false); toast.show('Payout account updated. Our team verifies new accounts before the next payout.'); },
          onError: (e) => setError(errorMessage(e)),
        })} />
      }>
        <Segmented value={pay.method} onChange={(m) => setPay({ ...pay, method: m })} options={[{ key: 'upi', label: 'UPI' }, { key: 'bank', label: 'Bank' }]} />
        {pay.method === 'upi' ? <TextField label="UPI ID" autoCapitalize="none" value={pay.upiId} onChangeText={(v) => setPay({ ...pay, upiId: v })} /> : (
          <>
            <TextField label="Account number" mono keyboardType="number-pad" value={pay.accountNumber} onChangeText={(v) => setPay({ ...pay, accountNumber: v })} />
            <TextField label="IFSC" mono autoCapitalize="characters" value={pay.ifsc} onChangeText={(v) => setPay({ ...pay, ifsc: v.toUpperCase() })} />
          </>
        )}
        <TextField label="Name on the account" value={pay.name} onChangeText={(v) => setPay({ ...pay, name: v })} />
        {p.account ? (
          <>
            <Text role="labelLarge">Code sent to your phone</Text>
            <OtpInput value={otp} onChange={setOtp} />
            <Notice tone="test">{'Test code: 123456. A code protects payouts on shared phones.'}</Notice>
          </>
        ) : null}
        {error ? <Text role="bodySmall" color="error">{error}</Text> : null}
        <Chip label="Payouts only go to an account in your verified name" icon="shield" />
      </BottomSheet>
    </Screen>
  );
}
