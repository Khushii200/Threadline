import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { addOrderNote, vouchForMaker } from '@/data/api/designer';
import {
  acceptFix, approveSample, cancelOrder, cancellationPreview, closeWithoutReview, decideChange, demoActAsMaker, getOrder, leaveReview, markDelivered, markFabricSent,
  nextDemoActions, requestChange, requestSampleChanges, resolveProblem, respondToDelay, type OrderVM,
} from '@/data/api/orders';
import { errorMessage, useAction } from '@/data/hooks';
import { VOUCH_STRENGTHS } from '@/domain/catalog';
import { formatINR } from '@/domain/money';
import { formatDate, relativeTime, timeLeft } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import {
  Badge, BottomSheet, Button, Card, ChipGroup, ConfirmDialog, Divider, ErrorState, Icon, KeyValue, Mascot, Notice, Screen, SectionHeader, SkeletonCard, Swatch, Text, TextField, TopBar, TrustChip, useToast,
} from '@/ui';

/** "Your turn" is relative to whoever is looking at the thread. */
function turnCopy(turn: 'designer' | 'maker' | 'threadline' | 'none', viewer: string) {
  if (turn === 'none') return 'No one waiting';
  if (turn === 'threadline') return 'Threadline’s turn';
  if (turn === viewer) return 'Your turn';
  return turn === 'designer' ? 'Designer’s turn' : 'Maker’s turn';
}

export default function OrderThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['order', id], queryFn: () => getOrder(id) });
  if (q.isLoading) return <Screen name="order" header={<TopBar />}><SkeletonCard lines={3} /><SkeletonCard lines={5} /></Screen>;
  if (q.isError || !q.data) return <Screen name="order" header={<TopBar />}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></Screen>;
  return <Thread vm={q.data} />;
}

function Thread({ vm }: { vm: OrderVM }) {
  const { colors } = useTheme();
  const toast = useToast();
  const o = vm.order;
  const isDesigner = vm.viewer === 'designer';
  const err = (e: unknown) => toast.show(errorMessage(e), { kind: 'error' });
  const ok = (m: string) => () => toast.show(m);
  const [sheet, setSheet] = useState<null | 'changes' | 'change' | 'review' | 'note' | 'fabric'>(null);
  const [text, setText] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [rating, setRating] = useState(5);
  const [vouchLine, setVouchLine] = useState('');
  const [strengths, setStrengths] = useState<string[]>([]);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const cancelPrev = useQuery({ queryKey: ['cancel-preview', o.id, o.status], queryFn: () => cancellationPreview(o.id), enabled: isDesigner });

  const approve = useAction(approveSample);
  const changes = useAction(({ t }: { t: string }) => requestSampleChanges(o.id, t));
  const delay = useAction((accept: boolean) => respondToDelay(o.id, accept));
  const fabric = useAction(({ t }: { t: string }) => markFabricSent(o.id, t));
  const delivered = useAction(markDelivered);
  const cancel = useAction(({ r }: { r: string }) => cancelOrder(o.id, r));
  const change = useAction(({ t }: { t: string }) => requestChange(o.id, t));
  const decide = useAction(({ cid, yes }: { cid: string; yes: boolean }) => decideChange(cid, yes));
  const resolve = useAction(({ did, c }: { did: string; c: 'accept_fix' | 'refund' | 'escalate' }) => resolveProblem(did, c));
  const fixOk = useAction(acceptFix);
  const review = useAction(({ r, t }: { r: number; t: string }) => leaveReview(o.id, r, t));
  const vouch = useAction(({ l, s }: { l: string; s: string[] }) => vouchForMaker(o.makerId, { line: l, strengths: s }));
  const close = useAction(closeWithoutReview);
  const note = useAction(({ t }: { t: string }) => addOrderNote(o.id, t));
  const demo = useAction(demoActAsMaker);

  const sampleUpdate = [...vm.updates].reverse().find((u) => u.kind === 'sample');
  const openDispute = vm.disputes.find((x) => x.status !== 'closed');
  const pricedChange = vm.changes.find((c) => c.status === 'priced');
  const turn = o.pendingDelay ? 'designer' : vm.meta.turn;
  const mine = turn === vm.viewer;
  const demoActions = vm.demo && isDesigner ? nextDemoActions(o.status, o, !!vm.disputes.find((x) => x.status === 'open')) : [];

  return (
    <Screen name="order" header={<TopBar title={vm.brief.title} subtitle={`${o.code} · ${vm.maker.businessName}${o.kind === 'repeat' ? ' · reorder' : o.kind === 'trial_sample' ? ' · trial sample' : ''}`} actions={vm.conversationId ? <Button label="Chat" variant="text" size="sm" icon="chat" onPress={() => router.push({ pathname: '/chat/[id]', params: { id: vm.conversationId! } })} /> : undefined} />}>
      {o.isTest ? <Notice tone="test">Test order. Payments and payouts here are simulated.</Notice> : null}

      {/* Who acts next */}
      <View style={{ padding: 14, borderRadius: radius.lg, backgroundColor: mine ? colors.primaryContainer : colors.surfaceContainerHigh, gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Icon name={turn === 'none' ? 'check_circle' : 'schedule'} color={mine ? 'onPrimaryContainer' : 'onSurface'} filled />
          <Text role="titleSmall" color={mine ? 'onPrimaryContainer' : 'onSurface'} style={{ flex: 1 }}>{vm.meta.label} · {turnCopy(turn, vm.viewer)}</Text>
        </View>
        <Text role="bodySmall" color={mine ? 'onPrimaryContainer' : 'onSurfaceVariant'}>
          {!isDesigner ? (o.status === 'paid_protected' && o.confirmBy ? `Confirm within ${timeLeft(o.confirmBy)}.` : o.status === 'delivered' && o.inspectionDeadline ? `${vm.designer.displayName} is inspecting (${timeLeft(o.inspectionDeadline)} left).` : vm.meta.note) : o.status === 'paid_protected' && o.confirmBy ? `${vm.maker.businessName} confirms within ${timeLeft(o.confirmBy)}. If not, you get a full refund.` : o.status === 'delivered' && o.inspectionDeadline ? `Inspect within ${timeLeft(o.inspectionDeadline)}. If you do nothing, the balance is released when the window ends.` : vm.meta.note}
        </Text>
      </View>

      {/* Action card for the designer */}
      {isDesigner ? (
        <>
          {o.pendingDelay ? (
            <Card tone="surfaceContainerHigh">
              <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="schedule" color="tertiary" filled /><Text role="titleSmall" style={{ flex: 1 }}>Running late</Text></View>
              <Text role="bodyMedium">{vm.maker.businessName} posted a new date: <Text role="titleSmall">{formatDate(o.pendingDelay.newDate)}</Text>{o.dueDate ? `, was ${formatDate(o.revisedDueDate ?? o.dueDate)}` : ''}. Reason: {o.pendingDelay.reason}</Text>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Button label="Accept new date" variant="filled" commits loading={delay.isPending} onPress={() => delay.mutate(true, { onSuccess: ok('New date accepted'), onError: err })} />
                <Button label="Cancel the unstarted part" variant="outlined" onPress={() => delay.mutate(false, { onSuccess: ok('Cancelled. What was still held is refunded (test).'), onError: err })} />
              </View>
            </Card>
          ) : null}

          {o.status === 'confirmed' && o.fabricBy === 'designer' ? (
            <Card>
              <Text role="titleSmall">Send your fabric</Text>
              <Text role="bodySmall" color="onSurfaceVariant">{vm.maker.businessName} counts it on arrival and posts a photo, so shortfalls are caught before cutting.</Text>
              <Button label="Mark fabric sent" variant="filled" icon="local_shipping" onPress={() => { setText(''); setSheet('fabric'); }} />
            </Card>
          ) : null}

          {o.status === 'sample_ready' ? (
            <Card>
              <Text role="titleSmall">Approve this sample?</Text>
              {sampleUpdate ? (
                <>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(sampleUpdate.photos.length ? sampleUpdate.photos : ['tone:#E9DCC0']).map((p, i) => <Swatch key={p + i} tone={p.startsWith('tone:') ? p.slice(5) : '#E9DCC0'} seed={`${o.id}${i}`} height={96} style={{ flex: 1 }} label={`Sample photo ${i + 1}`} />)}
                  </View>
                  <Text role="bodyMedium">“{sampleUpdate.note}”</Text>
                </>
              ) : null}
              <Text role="bodySmall" color="onSurfaceVariant">Approving starts the full run and releases {formatINR(vm.schedule.sample)} to {vm.maker.businessName}. The sample becomes the quality reference.</Text>
              <Button label="Approve sample" variant="spark" size="lg" commits loading={approve.isPending} onPress={() => approve.mutate(o.id, { onSuccess: ok(`Sample approved. ${formatINR(vm.schedule.sample)} released (test).`), onError: err })} />
              <Button label="Request changes" variant="outlined" fullWidth onPress={() => { setText(''); setFieldError(undefined); setSheet('changes'); }} />
            </Card>
          ) : null}

          {pricedChange ? (
            <Card>
              <Text role="titleSmall">{vm.maker.businessName} priced your change</Text>
              <Text role="bodyMedium">“{pricedChange.description}”</Text>
              <KeyValue k="Extra cost" v={formatINR(pricedChange.makerPricePaise ?? 0)} mono />
              {pricedChange.newDueDate ? <KeyValue k="New date" v={formatDate(pricedChange.newDueDate)} /> : null}
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Button label={`Approve and pay ${formatINR(pricedChange.makerPricePaise ?? 0)}`} commits onPress={() => decide.mutate({ cid: pricedChange.id, yes: true }, { onSuccess: ok('Change approved (test payment)'), onError: err })} />
                <Button label="Keep the original" variant="outlined" onPress={() => decide.mutate({ cid: pricedChange.id, yes: false }, { onSuccess: ok('Kept the original design'), onError: err })} />
              </View>
            </Card>
          ) : null}

          {o.status === 'dispatched' ? (
            <Card>
              <Text role="titleSmall">On its way</Text>
              {o.tracking ? <KeyValue k={o.tracking.carrier} v={o.tracking.number} mono /> : null}
              <Button label="It has arrived" variant="filled" icon="inventory_2" loading={delivered.isPending} onPress={() => delivered.mutate(o.id, { onSuccess: ok('Marked delivered. Inspect within the window.'), onError: err })} />
            </Card>
          ) : null}

          {o.status === 'delivered' ? (
            <Card>
              <Text role="titleSmall">Your pieces have arrived</Text>
              <Text role="bodySmall" color="onSurfaceVariant">Check them against the quote and the approved sample. Accept the good ones; only the rest is held back.</Text>
              <Button label="Inspect delivery" variant="spark" size="lg" icon="task_alt" onPress={() => router.push({ pathname: '/inspect/[id]', params: { id: o.id } })} />
            </Card>
          ) : null}

          {openDispute ? (
            <Card tone="errorContainer">
              <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="error" color="onErrorContainer" filled /><Text role="titleSmall" color="onErrorContainer" style={{ flex: 1 }}>Problem {openDispute.code} · {openDispute.piecesAffected} of {o.quantity} pieces</Text></View>
              <Text role="bodySmall" color="onErrorContainer">“{openDispute.description}”</Text>
              <Text role="bodySmall" color="onErrorContainer">{formatINR(openDispute.frozenAmountPaise)} held back. {vm.maker.businessName} replies within {vm.settings.makerDisputeReplyHours} hours, before Threadline steps in.</Text>
              {openDispute.makerResponse ? <Text role="bodyMedium" color="onErrorContainer">{vm.maker.businessName} replied: “{openDispute.makerResponse}”</Text> : null}
              {openDispute.status === 'maker_replied' || openDispute.status === 'open' ? (
                <View style={{ gap: 8 }}>
                  {openDispute.makerResponse ? <Button label="Accept the fix" commits onPress={() => resolve.mutate({ did: openDispute.id, c: 'accept_fix' }, { onSuccess: ok('Fix agreed. Money for those pieces stays held until they arrive.'), onError: err })} /> : null}
                  <Button label={`Take a refund of ${formatINR(openDispute.frozenAmountPaise)}`} variant="outlined" onPress={() => resolve.mutate({ did: openDispute.id, c: 'refund' }, { onSuccess: ok('Refund recorded (test). The order closes at the accepted quantity.'), onError: err })} />
                  <Button label="Ask Threadline to decide" variant="text" onPress={() => resolve.mutate({ did: openDispute.id, c: 'escalate' }, { onSuccess: ok(`Threadline decides within ${vm.settings.opsDecisionWorkingDays} working days, using the order record.`), onError: err })} />
                </View>
              ) : openDispute.status === 'fix_agreed' ? (
                <Button label="Fixed pieces arrived and are fine" commits onPress={() => fixOk.mutate(openDispute.id, { onSuccess: ok('Fixed pieces accepted. Balance released.'), onError: err })} />
              ) : openDispute.status === 'escalated' ? <Badge label="With Threadline" icon="gavel" tone="primary" /> : null}
            </Card>
          ) : null}

          {o.status === 'accepted' && !vm.review ? (
            <Card tone="secondaryContainer">
              <View style={{ alignItems: 'center' }}><Mascot pose="love" height={90} /></View>
              <Text role="titleSmall" color="onSecondaryContainer">Would you stand behind {vm.maker.businessName}?</Text>
              <Text role="bodySmall" color="onSecondaryContainer">A vouch puts your name next to theirs for people who know you. A review rates this order. Saved to My Book either way.</Text>
              <Button label="Review and vouch" variant="filled" onPress={() => { setVouchLine(''); setText(''); setSheet('review'); }} />
              <Button label="Close without a review" variant="text" onPress={() => close.mutate(o.id, { onSuccess: ok('Order closed and saved to My Book'), onError: err })} />
            </Card>
          ) : null}

          {['closed', 'reviewed'].includes(o.status) && o.kind !== 'trial_sample' ? (
            <Card>
              <Text role="titleSmall">Saved to My Book</Text>
              <Text role="bodySmall" color="onSurfaceVariant">Maker, price, quantity, lead time and your notes are kept for next time.</Text>
              <Button label="Reorder" variant="tonal" icon="restart_alt" onPress={() => router.push({ pathname: '/reorder/[orderId]', params: { orderId: o.id } })} />
            </Card>
          ) : null}
        </>
      ) : (
        <Notice tone="info" icon="chat">{`${vm.maker.businessName} runs this order on WhatsApp: every step, photo and payment for them happens in the Threadline chat.`}</Notice>
      )}

      {demoActions.length ? (
        <Card tone="surfaceContainerLowest" outlined>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="construction" size={18} color="onSurfaceVariant" /><Text role="labelLarge" color="onSurfaceVariant">Demo controls · act as {vm.maker.businessName}</Text></View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {demoActions.map((a) => <Button key={a.kind} label={a.label} variant="outlined" size="sm" loading={demo.isPending} onPress={() => demo.mutate({ kind: a.kind, orderId: o.id } as never, { onSuccess: ok(`${a.label} (demo)`), onError: err })} />)}
          </View>
          <Text role="labelSmall" color="outline">Runs the maker’s real command, so every rule and payment step applies. Local demo only.</Text>
        </Card>
      ) : null}

      {/* Timeline */}
      <SectionHeader title="Stages" />
      <View style={{ gap: 0 }}>
        {vm.timeline.map((s, i) => (
          <View key={s.key} style={{ flexDirection: 'row', gap: 12, minHeight: 36 }}>
            <View style={{ alignItems: 'center', width: 20 }}>
              <Icon name={s.state === 'done' ? 'check_circle' : s.state === 'current' ? 'radio_button_checked' : 'radio_button_unchecked'} size={20} color={s.state === 'done' ? 'secondary' : s.state === 'current' ? 'tertiary' : 'outline'} filled={s.state !== 'upcoming'} />
              {i < vm.timeline.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: s.state === 'done' ? colors.secondary : colors.outlineVariant }} /> : null}
            </View>
            <Text role={s.state === 'current' ? 'titleSmall' : 'bodyMedium'} color={s.state === 'upcoming' ? 'onSurfaceVariant' : 'onSurface'} style={{ flex: 1, paddingBottom: 12 }}>
              {s.label}{s.state === 'done' ? '' : s.state === 'current' ? ' · now' : ''}
            </Text>
          </View>
        ))}
      </View>

      {/* Updates */}
      <SectionHeader title="Updates" subtitle="Every update stays on record here." />
      {[...vm.updates].reverse().map((u) => (
        <View key={u.id} style={{ gap: 6, padding: 12, borderRadius: radius.md, backgroundColor: u.authorKind === 'threadline' ? 'transparent' : colors.surfaceContainerLow, borderWidth: u.authorKind === 'threadline' ? 1 : 0, borderColor: colors.outlineVariant }}>
          <Text role="labelMedium" color="onSurfaceVariant">{u.authorKind === 'maker' ? vm.maker.businessName : u.authorKind === 'designer' ? (isDesigner ? 'You' : vm.designer.displayName) : 'Threadline'} · {u.kind === 'delay' ? 'Delay' : u.kind === 'sample' ? 'Pre-production sample' : u.kind === 'dispatch' ? 'Dispatch' : u.kind === 'fabric_count' ? 'Fabric received' : 'Update'} · {relativeTime(u.createdAt)}</Text>
          <Text role="bodyMedium">{u.note}</Text>
          {u.photos.length ? <View style={{ flexDirection: 'row', gap: 6 }}>{u.photos.map((p, i) => <Swatch key={p + i} tone={p.startsWith('tone:') ? p.slice(5) : '#E9DCC0'} seed={u.id + i} height={64} style={{ flex: 1 }} />)}</View> : null}
          {u.tracking ? <Text role="monoSmall">{u.tracking.carrier} · {u.tracking.number}</Text> : null}
          {u.count != null ? <Text role="monoSmall">Count: {u.count} pcs</Text> : null}
        </View>
      ))}

      {/* Money */}
      {isDesigner ? (<>
      <SectionHeader title="Protected payment" subtitle="Test mode: no real money moves." />
      <Card>
        <KeyValue k="Order value" helper="The maker receives this in full" v={formatINR(o.agreedTotalPaise)} mono strong />
        <KeyValue k="Released to maker" v={formatINR(vm.balances.released)} mono />
        <KeyValue k="Still held for you" v={formatINR(vm.balances.held)} mono />
        {vm.balances.frozen ? <KeyValue k="Frozen (disputed)" v={formatINR(vm.balances.frozen)} mono /> : null}
        {vm.balances.refunded ? <KeyValue k="Refunded to you" v={formatINR(vm.balances.refunded)} mono /> : null}
        {isDesigner ? <KeyValue k="Threadline fee (separate)" v={formatINR(o.platformFeePaise)} mono /> : null}
        <Divider />
        <Text role="labelMedium" color="onSurfaceVariant">Ledger</Text>
        {vm.transactions.filter((t) => isDesigner || t.type !== 'fee').map((t) => (
          <View key={t.id} style={{ flexDirection: 'row', gap: 8 }}>
            <Text role="bodySmall" style={{ flex: 1 }}>{t.reason}</Text>
            <Text role="monoSmall">{t.type === 'refund' ? '−' : ''}{formatINR(t.amountPaise)}</Text>
          </View>
        ))}
      </Card>

      </>) : null}

      <SectionHeader title="The job" />
      <Card>
        <KeyValue k="Quantity" v={`${o.quantity} pcs${o.acceptedQuantity != null && o.acceptedQuantity !== o.quantity ? ` · ${o.acceptedQuantity} accepted` : ''}`} mono />
        <KeyValue k="Landed per piece" v={formatINR(vm.quote.landedPerPiecePaise)} mono />
        <KeyValue k="Fabric" v={o.fabricBy === 'designer' ? (isDesigner ? 'You supply it' : `${vm.designer.displayName} supplies it`) : (isDesigner ? 'Maker sources it' : 'You source it')} />
        <KeyValue k="Due" v={formatDate(o.revisedDueDate ?? o.dueDate)} />
        {vm.contact?.phone && isDesigner ? <KeyValue k="Maker’s phone" v={vm.contact.phone} mono /> : isDesigner ? <Text role="bodySmall" color="onSurfaceVariant">Phone numbers are shared once the maker confirms.</Text> : null}
        {vm.myVouch ? <TrustChip kind={vm.myVouch.kind === 'order_backed' ? 'order_backed' : 'outside'} detail={vm.myVouch.kind === 'order_backed' ? 'You vouched, order-backed' : 'You vouched, outside Threadline'} compact /> : null}
      </Card>

      {isDesigner ? (
        <>
          {vm.notes.map((n) => <Text key={n.id} role="bodySmall">Your note: {n.body}</Text>)}
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button label="Add a note for next time" variant="text" size="sm" icon="edit" onPress={() => { setText(''); setSheet('note'); }} />
            {['sample_approved', 'in_production'].includes(o.status) ? <Button label="Change the order" variant="text" size="sm" onPress={() => { setText(''); setFieldError(undefined); setSheet('change'); }} /> : null}
            {cancelPrev.data?.allowed ? <Button label="Cancel order" variant="text" size="sm" onPress={() => setConfirmCancel(true)} /> : null}
          </View>
        </>
      ) : null}

      {/* Sheets */}
      <BottomSheet visible={sheet === 'changes'} onClose={() => setSheet(null)} title="What should change?" footer={
        <Button label={`Send to ${vm.maker.businessName}`} size="lg" loading={changes.isPending} onPress={() => changes.mutate({ t: text }, { onSuccess: () => { setSheet(null); toast.show('Changes sent. Nothing more is released until you approve the new sample.'); }, onError: (e) => setFieldError(errorMessage(e)) })} />
      }>
        <TextField label="Changes" multiline value={text} onChangeText={(t) => { setText(t); setFieldError(undefined); }} error={fieldError} placeholder="e.g. Second colour a shade lighter; keep the buti spacing." />
        <Text role="bodySmall" color="onSurfaceVariant">{vm.settings.freeSampleRevisions} free revision is included. Nothing more is released until you approve.</Text>
      </BottomSheet>

      <BottomSheet visible={sheet === 'fabric'} onClose={() => setSheet(null)} title="Fabric sent" footer={
        <Button label="Mark fabric sent" size="lg" loading={fabric.isPending} onPress={() => fabric.mutate({ t: text }, { onSuccess: () => { setSheet(null); toast.show('Marked sent. The maker counts it on arrival.'); }, onError: err })} />
      }>
        <TextField label="Courier and tracking" optional value={text} onChangeText={setText} placeholder="e.g. Delhivery DLV12345, 100 cut lengths" />
      </BottomSheet>

      <BottomSheet visible={sheet === 'change'} onClose={() => setSheet(null)} title="Change the order" footer={
        <Button label={`Ask ${vm.maker.businessName} for a price`} size="lg" loading={change.isPending} onPress={() => change.mutate({ t: text }, { onSuccess: () => { setSheet(null); toast.show('Change sent. The maker prices it before any work changes.'); }, onError: (e) => setFieldError(errorMessage(e)) })} />
      }>
        <Text role="bodySmall" color="onSurfaceVariant">The sample is approved, so a change is priced by the maker before work continues. Pieces already made cannot change.</Text>
        <TextField label="Describe the change" multiline value={text} onChangeText={(t) => { setText(t); setFieldError(undefined); }} error={fieldError} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'note'} onClose={() => setSheet(null)} title="Note for next time" footer={
        <Button label="Save note" size="lg" onPress={() => note.mutate({ t: text }, { onSuccess: () => { setSheet(null); toast.show('Note saved to My Book'); }, onError: err })} />
      }>
        <TextField label="What to remember" multiline value={text} onChangeText={setText} placeholder="e.g. Allow a day of drying per colour." />
      </BottomSheet>

      <BottomSheet visible={sheet === 'review'} onClose={() => setSheet(null)} title={`Review ${vm.maker.businessName}`} footer={
        <Button label="Save review and vouch" size="lg" loading={review.isPending || vouch.isPending} onPress={async () => {
          try {
            if (vouchLine.trim() && !vm.myVouch) await vouch.mutateAsync({ l: vouchLine, s: strengths });
            await review.mutateAsync({ r: rating, t: text });
            setSheet(null); toast.show(vouchLine.trim() && !vm.myVouch ? 'Reviewed and vouched (order-backed). Saved to My Book.' : 'Review saved. Order closed and saved to My Book.');
          } catch (e) { err(e); }
        }} />
      }>
        <Text role="labelLarge">Rating for this order</Text>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {[1, 2, 3, 4, 5].map((n) => <Button key={n} label={n <= rating ? '★' : '☆'} variant="text" size="sm" a11yLabel={`${n} stars`} onPress={() => setRating(n)} />)}
        </View>
        <TextField label="Review" optional multiline value={text} onChangeText={setText} />
        {vm.myVouch ? <TrustChip kind={vm.myVouch.kind === 'order_backed' ? 'order_backed' : 'outside'} detail={vm.myVouch.kind === 'order_backed' ? 'Your vouch is now order-backed' : 'You already vouched'} /> : (
          <>
            <TextField label="Your vouch, in one line" optional multiline value={vouchLine} onChangeText={setVouchLine} helper="This one is marked order-backed." />
            <ChipGroup options={VOUCH_STRENGTHS} value={strengths} onChange={(v) => setStrengths(v.slice(0, 4))} />
          </>
        )}
      </BottomSheet>

      <ConfirmDialog visible={confirmCancel} title="Cancel this order?"
        body={cancelPrev.data ? `You get back ${formatINR(cancelPrev.data.refund)} (test).${cancelPrev.data.makerKeeps ? ` ${formatINR(cancelPrev.data.makerKeeps)} already released stays with the maker for work done.` : ''}${cancelPrev.data.settled ? '' : ' The rules for cancelling after confirmation are still being decided, so this amount is provisional.'}` : ''}
        confirmLabel="Cancel order" cancelLabel="Keep the order" destructive loading={cancel.isPending}
        onCancel={() => setConfirmCancel(false)} onConfirm={() => cancel.mutate({ r: 'Changed my plans' }, { onSuccess: () => { setConfirmCancel(false); toast.show('Order cancelled. Refund recorded (test).'); }, onError: err })} />
    </Screen>
  );
}
