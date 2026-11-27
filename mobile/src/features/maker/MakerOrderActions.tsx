import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { makerOrder } from '@/data/api/maker';
import type { OrderVM } from '@/data/api/orders';
import { errorMessage, useAction } from '@/data/hooks';
import { formatINR } from '@/domain/money';
import { formatDate, timeLeft } from '@/lib/format';
import { radius } from '@/theme/tokens';
import { BottomSheet, Button, Card, ChipGroup, KeyValue, Notice, Stepper, Text, TextField, useToast } from '@/ui';
import { pickPhotos } from './useUpload';

type Sheet = null | 'cannot' | 'fabric' | 'sample' | 'update' | 'delay' | 'pack' | 'dispatch' | 'problem' | 'price';
const DELAY_DAYS = [2, 3, 5, 7, 10];

/** Everything the maker can do on this order right now (IA Partner 3: confirm, stage photo, post delay). */
export function MakerOrderActions({ vm }: { vm: OrderVM }) {
  const toast = useToast();
  const o = vm.order;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [note, setNote] = useState('');
  const [count, setCount] = useState(o.quantity);
  const [photos, setPhotos] = useState<string[]>([]);
  const [days, setDays] = useState<number | null>(null);
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string>();
  const run = useAction(async (fn: () => Promise<unknown>) => fn());

  const open = (s: Sheet) => { setNote(''); setPhotos([]); setError(undefined); setCount(o.quantity); setDays(null); setSheet(s); };
  const go = (fn: () => Promise<unknown>, done: string) => run.mutate(fn, { onSuccess: () => { setSheet(null); toast.show(done); }, onError: (e) => setError(errorMessage(e)) });
  const addPhotos = async () => { try { const p = await pickPhotos(4); setPhotos((x) => [...x, ...p.map((i) => i.uri)].slice(0, 6)); } catch (e) { toast.show(errorMessage(e) || 'Could not open photos.', { kind: 'error' }); } };
  const due = o.revisedDueDate ?? o.dueDate;
  const delayDate = days && due ? new Date(Math.max(new Date(due).getTime(), Date.now()) + days * 86400000).toISOString() : undefined;
  const openDispute = vm.disputes.find((x) => x.status === 'open');
  const changeToPrice = vm.changes.find((c) => c.status === 'requested');
  const lastChanges = [...vm.sampleReviews].reverse().find((r) => r.decision === 'changes');
  const canDelay = ['confirmed', 'fabric_in_transit', 'fabric_received', 'sampling', 'changes_requested', 'sample_approved', 'in_production', 'quality_check', 'ready_to_send'].includes(o.status);

  const photoRow = (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {photos.map((p) => <Image key={p} source={{ uri: p }} style={{ width: 64, height: 64, borderRadius: radius.sm }} accessibilityLabel="Photo to post" />)}
      </View>
      <Button label={photos.length ? 'Add more photos' : 'Add photos'} variant="outlined" size="sm" icon="photo_camera" onPress={addPhotos} />
    </View>
  );

  const card = (title: string, body: string, actions: React.ReactNode) => (
    <Card tone="secondaryContainer">
      <Text role="titleSmall" color="onSecondaryContainer">{title}</Text>
      <Text role="bodySmall" color="onSecondaryContainer">{body}</Text>
      <View style={{ gap: 8 }}>{actions}</View>
    </Card>
  );

  return (
    <>
      {o.status === 'paid_protected' ? card(`${vm.designer.displayName} booked your quote`,
        `${formatINR(o.agreedTotalPaise)} is in protected payment. Confirm within ${o.confirmBy ? timeLeft(o.confirmBy) : `${vm.settings.makerConfirmHours} h`}${vm.schedule.advance ? ` and your material advance of ${formatINR(vm.schedule.advance)} is released` : ''}. If you do not confirm in time, she is refunded and the order goes to another maker.`,
        <>
          <Button label="Confirm order" variant="spark" size="lg" commits loading={run.isPending} onPress={() => go(() => makerOrder.confirm(o.id), vm.schedule.advance ? `Confirmed. ${formatINR(vm.schedule.advance)} advance is on its way (test payout).` : 'Confirmed.')} />
          <Button label="I cannot take this order" variant="text" onPress={() => open('cannot')} />
        </>) : null}

      {(o.status === 'confirmed' && o.fabricBy === 'designer') || o.status === 'fabric_in_transit' ? card(o.status === 'fabric_in_transit' ? 'Fabric is on its way' : 'Waiting for her fabric',
        'Count it when it arrives and post a photo, before cutting. Shortfalls are flagged now, not later.',
        <Button label="Fabric arrived: count it" variant="filled" icon="inventory_2" onPress={() => open('fabric')} />) : null}

      {(o.status === 'confirmed' && o.fabricBy !== 'designer') || o.status === 'fabric_received' ? card(o.kind === 'trial_sample' ? 'Make the trial piece' : 'Make the pre-production sample',
        o.kind === 'trial_sample' ? 'This order is the sample.' : 'Post photos when it is ready. The designer approves it before the full run, and approval releases your next payment.',
        <Button label={o.kind === 'trial_sample' ? 'Start making it' : 'Start the sample'} variant="filled" loading={run.isPending}
          onPress={() => go(() => makerOrder.progress(o.id, o.kind === 'trial_sample' ? 'start_production' : 'start_sampling', ''), 'Marked as started')} />) : null}

      {o.status === 'sampling' || o.status === 'changes_requested' ? card(o.status === 'changes_requested' ? 'Revise the sample' : 'Post the sample',
        o.status === 'changes_requested' && lastChanges?.notes ? `She asked: “${lastChanges.notes}”` : 'Photograph the full piece, a close-up and next to her swatch.',
        <Button label="Post sample photos" variant="filled" icon="photo_camera" onPress={() => open('sample')} />) : null}

      {o.status === 'sample_ready' ? <Notice tone="info" icon="schedule">Waiting for the designer to approve your sample. Approval releases your next payment.</Notice> : null}

      {o.status === 'sample_approved' ? card('Sample approved', `${formatINR(vm.schedule.sample)} released. The approved sample is the quality reference for every piece.`,
        <Button label="Start the full run" variant="filled" loading={run.isPending} onPress={() => go(() => makerOrder.progress(o.id, 'start_production', 'Full run started.'), 'Full run started')} />) : null}

      {o.status === 'in_production' ? card('In production', 'Post an update with photos at each stage. She sees it straight away.',
        <>
          <Button label="Post an update" variant="filled" icon="photo_camera" onPress={() => open('update')} />
          <Button label="All made: start quality check" variant="outlined" loading={run.isPending} onPress={() => go(() => makerOrder.progress(o.id, 'start_qc', 'Checking every piece against the approved sample.'), 'Quality check started')} />
        </>) : null}

      {o.status === 'quality_check' ? card('Quality check', 'Check each piece against the approved sample, then pack and count.',
        <Button label="Packed and counted" variant="filled" onPress={() => open('pack')} />) : null}

      {o.status === 'ready_to_send' ? card('Ready to send', 'Add the courier and tracking number. Count must match the order.',
        <Button label="Dispatch" variant="filled" icon="local_shipping" onPress={() => open('dispatch')} />) : null}

      {o.status === 'dispatched' || o.status === 'delivered' ? <Notice tone="info" icon="local_shipping">{o.status === 'delivered' ? `Delivered. She has ${o.inspectionDeadline ? timeLeft(o.inspectionDeadline) : 'the inspection window'} to inspect; the balance is released when she accepts or the window ends.` : 'On its way. The balance is released after delivery and inspection.'}</Notice> : null}

      {openDispute ? card(`Problem ${openDispute.code}: ${openDispute.piecesAffected} pieces`, `“${openDispute.description}” ${formatINR(openDispute.frozenAmountPaise)} is held until it is sorted. Reply within ${vm.settings.makerDisputeReplyHours} hours, before Threadline steps in.`,
        <Button label="Reply with a fix" variant="filled" onPress={() => open('problem')} />) : null}

      {changeToPrice ? card('Change requested', `“${changeToPrice.description}” Price it before any work changes.`,
        <Button label="Price this change" variant="filled" onPress={() => { setAmount(''); open('price'); }} />) : null}

      {canDelay && !o.pendingDelay ? <Button label="Running late? Post a new date" variant="text" size="sm" icon="schedule" onPress={() => open('delay')} /> : null}
      {o.pendingDelay ? <Notice tone="info" icon="schedule">{`You posted a new date: ${formatDate(o.pendingDelay.newDate)}. Waiting for the designer to accept.`}</Notice> : null}

      <Card>
        <Text role="titleSmall">Your money on this order</Text>
        <KeyValue k="You receive, in full" v={formatINR(o.agreedTotalPaise)} mono strong />
        <KeyValue k="Advance (on confirming)" v={formatINR(vm.schedule.advance)} mono />
        <KeyValue k="When the sample is approved" v={formatINR(vm.schedule.sample)} mono />
        <KeyValue k="When delivery is accepted" v={formatINR(vm.schedule.delivery)} mono />
        <KeyValue k="Released so far" v={formatINR(vm.balances.released)} mono />
      </Card>

      <BottomSheet visible={sheet === 'cannot'} onClose={() => setSheet(null)} title="Cannot take this order" footer={
        <Button label="Turn down the order" variant="danger" size="lg" loading={run.isPending} onPress={() => go(() => makerOrder.cannotTake(o.id, note), 'Turned down. She gets a full refund.')} />}>
        <Text role="bodyMedium" color="onSurfaceVariant">She gets a full refund and picks another quote. Turning down booked orders affects your reliability.</Text>
        <TextField label="Why" multiline value={note} onChangeText={(t) => { setNote(t); setError(undefined); }} error={error} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'fabric'} onClose={() => setSheet(null)} title="Count the fabric" footer={
        <Button label="Post fabric received" size="lg" loading={run.isPending} onPress={() => go(() => makerOrder.progress(o.id, 'fabric_received', note || `${count} pieces of fabric counted.`, { count, photos }), 'Fabric count posted')} />}>
        <Text role="labelLarge">Pieces or lengths counted</Text>
        <Stepper label="Count" value={count} onChange={setCount} min={0} max={o.quantity * 3} />
        {count < o.quantity ? <Notice tone="warning" icon="warning">{`Short by ${o.quantity - count}. Say so in the note: work pauses until the designer replies.`}</Notice> : null}
        <TextField label="Note" optional multiline value={note} onChangeText={setNote} placeholder="e.g. No stains or damage. Washing it tonight." />
        {photoRow}
        {error ? <Text role="bodySmall" color="error">{error}</Text> : null}
      </BottomSheet>

      <BottomSheet visible={sheet === 'sample'} onClose={() => setSheet(null)} title="Post the sample" footer={
        <Button label="Send sample to designer" size="lg" commits loading={run.isPending} disabled={!photos.length} onPress={() => go(() => makerOrder.progress(o.id, 'submit_sample', note || 'Pre-production sample ready.', { photos }), 'Sample sent. The designer approves or asks for changes.')} />}>
        {photoRow}
        <TextField label="Note for the designer" multiline value={note} onChangeText={setNote} placeholder="e.g. Second colour slightly deeper than your swatch; I can lighten it." />
        {!photos.length ? <Text role="bodySmall" color="onSurfaceVariant">Add at least one photo.</Text> : null}
        {error ? <Text role="bodySmall" color="error">{error}</Text> : null}
      </BottomSheet>

      <BottomSheet visible={sheet === 'update'} onClose={() => setSheet(null)} title="Post an update" footer={
        <Button label="Post update" size="lg" loading={run.isPending} onPress={() => go(() => makerOrder.update(o.id, note, photos), 'Update posted')} />}>
        <TextField label="What is happening" multiline value={note} onChangeText={(t) => { setNote(t); setError(undefined); }} error={error} placeholder="e.g. First colour on 40 of 100. Second colour starts tomorrow." />
        {photoRow}
      </BottomSheet>

      <BottomSheet visible={sheet === 'pack'} onClose={() => setSheet(null)} title="Packed and counted" footer={
        <Button label="Mark ready to send" size="lg" loading={run.isPending} onPress={() => go(() => makerOrder.progress(o.id, 'qc_passed', note || `All ${count} pieces checked and packed.`, { count, photos }), 'Ready to send')} />}>
        <Stepper label="Final count" value={count} onChange={setCount} min={0} max={o.quantity * 2} />
        {photoRow}
        {error ? <Text role="bodySmall" color="error">{error}</Text> : null}
      </BottomSheet>

      <BottomSheet visible={sheet === 'dispatch'} onClose={() => setSheet(null)} title="Dispatch" footer={
        <Button label="Dispatch" size="lg" commits loading={run.isPending} onPress={() => go(() => makerOrder.dispatch(o.id, { carrier, number: tracking }, count), 'Dispatched. The designer can track it.')} />}>
        <TextField label="Courier" value={carrier} onChangeText={(t) => { setCarrier(t); setError(undefined); }} placeholder="e.g. Delhivery" />
        <TextField label="Tracking number" mono value={tracking} onChangeText={(t) => { setTracking(t); setError(undefined); }} autoCapitalize="characters" />
        <Text role="labelLarge">Pieces in the parcel</Text>
        <Stepper label="Count" value={count} onChange={setCount} min={0} max={o.quantity * 2} />
        {error ? <Text role="bodySmall" color="error">{error}</Text> : null}
      </BottomSheet>

      <BottomSheet visible={sheet === 'delay'} onClose={() => setSheet(null)} title="Post a new date" footer={
        <Button label="Post delay" size="lg" loading={run.isPending} disabled={!delayDate} onPress={() => go(() => makerOrder.delay(o.id, delayDate!, note), 'Delay posted. Saying so early protects your rating.')} />}>
        <Text role="bodyMedium" color="onSurfaceVariant">{`Due ${formatDate(due)}. Telling the designer before the date protects your rating. She can accept the new date or cancel what has not started.`}</Text>
        <Text role="labelLarge">How many more days?</Text>
        <ChipGroup options={DELAY_DAYS.map((d) => ({ key: String(d), label: `${d} days` }))} value={days ? [String(days)] : []} onChange={(v) => setDays(Number(v[v.length - 1]) || null)} multi={false} />
        {delayDate ? <Text role="bodySmall">New date: {formatDate(delayDate)}</Text> : null}
        <TextField label="Reason" multiline value={note} onChangeText={(t) => { setNote(t); setError(undefined); }} error={error} placeholder="e.g. The indigo vat needs two more days to rest." />
      </BottomSheet>

      <BottomSheet visible={sheet === 'problem'} onClose={() => setSheet(null)} title="Reply with a fix" footer={
        <Button label="Send reply" size="lg" loading={run.isPending} onPress={() => go(() => makerOrder.replyProblem(openDispute!.id, note), 'Reply sent')} />}>
        <TextField label="Your fix" multiline value={note} onChangeText={(t) => { setNote(t); setError(undefined); }} error={error} placeholder="e.g. I will reprint those pieces at my cost and send them in 5 days." />
      </BottomSheet>

      <BottomSheet visible={sheet === 'price'} onClose={() => setSheet(null)} title="Price the change" footer={
        <Button label="Send price" size="lg" loading={run.isPending} onPress={() => go(() => makerOrder.priceChange(changeToPrice!.id, Number(amount) || 0, days && due ? new Date(new Date(due).getTime() + days * 86400000).toISOString() : undefined), 'Price sent to the designer')} />}>
        <TextField label="Extra cost" prefix="₹" mono keyboardType="numeric" value={amount} onChangeText={setAmount} helper="Added to protected payment and released with the final part." />
        <Text role="labelLarge">Extra days needed <Text role="bodySmall" color="onSurfaceVariant">Optional</Text></Text>
        <ChipGroup options={[{ key: '0', label: 'None' }, ...DELAY_DAYS.map((d) => ({ key: String(d), label: `${d} days` }))]} value={[String(days ?? 0)]} onChange={(v) => setDays(Number(v[v.length - 1]) || null)} multi={false} />
        {error ? <Text role="bodySmall" color="error">{error}</Text> : null}
      </BottomSheet>
    </>
  );
}
