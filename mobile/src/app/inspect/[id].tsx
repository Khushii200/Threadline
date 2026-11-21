import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useQuery } from '@tanstack/react-query';
import { getOrder, inspectDelivery } from '@/data/api/orders';
import { errorMessage, useAction } from '@/data/hooks';
import { partAcceptance } from '@/domain/ledger';
import { formatINR } from '@/domain/money';
import type { DisputeRemedy, DisputeType } from '@/domain/types';
import { timeLeft } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Button, Card, CheckRow, ChipGroup, ErrorState, Icon, KeyValue, Notice, Screen, SectionHeader, SkeletonCard, Stepper, Text, TextField, TopBar, useToast } from '@/ui';

const CHECKS = [
  { key: 'count', label: 'Count matches the dispatch' },
  { key: 'placement', label: 'Print placement and spacing match the approved sample' },
  { key: 'colour', label: 'Colours match the approved sample' },
  { key: 'defects', label: 'No stains, holes or misprints' },
];
const TYPES: { key: DisputeType; label: string }[] = [{ key: 'quality', label: 'Quality' }, { key: 'damaged', label: 'Damaged' }, { key: 'wrong_quantity', label: 'Wrong quantity' }, { key: 'late', label: 'Late' }, { key: 'other', label: 'Other' }];
const REMEDIES: { key: DisputeRemedy; label: string }[] = [{ key: 'rework', label: 'Rework' }, { key: 'replacement', label: 'Replacement' }, { key: 'partial_refund', label: 'Refund these pieces' }, { key: 'full_refund', label: 'Full refund' }];

/** Delivery inspection (IA flow 13): accept all, or accept the good pieces and report the rest. */
export default function Inspect() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['order', id], queryFn: () => getOrder(id) });
  const inspect = useAction((v: Parameters<typeof inspectDelivery>[1]) => inspectDelivery(id, v));
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [faulty, setFaulty] = useState(0);
  const [type, setType] = useState<DisputeType>('quality');
  const [remedy, setRemedy] = useState<DisputeRemedy>('rework');
  const [desc, setDesc] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  if (q.isLoading) return <Screen name="inspect" header={<TopBar />}><SkeletonCard lines={5} /></Screen>;
  if (q.isError || !q.data) return <Screen name="inspect" header={<TopBar />}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const vm = q.data;
  const o = vm.order;
  if (o.status !== 'delivered') return <Screen name="inspect" header={<TopBar title="Inspection" />}><Notice tone="info">{`Inspection is not open for this order (it is ${vm.meta.label.toLowerCase()}).`}</Notice><Button label="Back to the order" onPress={() => router.back()} /></Screen>;
  const pa = partAcceptance(o, vm.balances.held, faulty);

  const addPhoto = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 6, quality: 0.5 });
      if (!r.canceled) setPhotos([...photos, ...r.assets.map((a) => a.uri)].slice(0, 8));
    } catch { toast.show('Could not open your photos. Check photo permissions.', { kind: 'error' }); }
  };
  const submit = () => {
    setError(undefined);
    inspect.mutate(faulty ? { faulty, checklist: checks, problem: { type, description: desc, remedy, photos } } : { faulty: 0, checklist: checks }, {
      onSuccess: (r) => { toast.show(faulty ? `${o.quantity - faulty} pieces accepted. ${formatINR(r.frozen)} held for the rest (test).` : `All accepted. ${formatINR(r.released)} released (test).`); if (router.canGoBack()) router.back(); else router.replace({ pathname: '/order/[id]', params: { id } }); },
      onError: (e) => setError(errorMessage(e)),
    });
  };

  return (
    <Screen name="inspect" header={<TopBar title="Delivery inspection" subtitle={`${o.code} · ${vm.maker.businessName}`} />}
      footer={<>{error ? <Notice tone="error" icon="error">{error}</Notice> : null}<Button label={faulty ? `Accept ${o.quantity - faulty} and report ${faulty}` : `Accept all ${o.quantity} pieces`} variant={faulty ? 'filled' : 'spark'} size="lg" commits loading={inspect.isPending} onPress={submit} /></>}>
      {o.inspectionDeadline ? <Notice tone="warning" icon="schedule" title={`Inspection window: ${timeLeft(o.inspectionDeadline)} left`}>{`If you do nothing, the balance is released when the window ends. ${vm.inspectionHours} hours for this order size (a working assumption).`}</Notice> : null}
      <SectionHeader title="Check the pieces against the quote" />
      {CHECKS.map((c) => <CheckRow key={c.key} label={c.label} checked={!!checks[c.key]} onPress={() => setChecks({ ...checks, [c.key]: !checks[c.key] })} />)}

      <SectionHeader title="Pieces with a problem" subtitle="Accept the good ones now. Only the rest is held back." />
      <Stepper label="Faulty pieces" value={faulty} onChange={setFaulty} min={0} max={o.quantity} />
      <Card>
        <KeyValue k={`Released for ${o.quantity - faulty} good pieces`} v={formatINR(pa.release)} mono />
        <KeyValue k={`Held back for ${faulty} pieces`} v={formatINR(pa.frozen)} mono />
        <Text role="bodySmall" color="onSurfaceVariant">The maker is paid for the good pieces straight away. Only the disputed amount waits.</Text>
      </Card>

      {faulty > 0 ? (
        <>
          <Text role="labelLarge">What is wrong?</Text>
          <ChipGroup options={TYPES} value={[type]} onChange={(v) => setType((v[v.length - 1] as DisputeType) ?? 'quality')} multi={false} />
          <TextField label="What you see" multiline value={desc} onChangeText={(t) => { setDesc(t); setError(undefined); }} placeholder="e.g. Indigo has run into the white ground around the neckline on 4 kurtas." />
          <Text role="labelLarge">Photos (at least 2)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {photos.map((p) => <Image key={p} source={{ uri: p }} style={{ width: 72, height: 72, borderRadius: radius.sm }} accessibilityLabel="Problem photo" />)}
            <Pressable accessibilityRole="button" accessibilityLabel="Add photos" onPress={addPhoto} style={{ width: 72, height: 72, borderRadius: radius.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.outline, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="photo_camera" color="onSurfaceVariant" />
            </Pressable>
          </View>
          <Text role="labelLarge">What would you like?</Text>
          <ChipGroup options={REMEDIES} value={[remedy]} onChange={(v) => setRemedy((v[v.length - 1] as DisputeRemedy) ?? 'rework')} multi={false} />
          <Text role="bodySmall" color="onSurfaceVariant">{`${vm.maker.businessName} has ${vm.settings.makerDisputeReplyHours} hours to reply with a fix. If not, Threadline steps in and decides in your favour by default.`}</Text>
        </>
      ) : null}
    </Screen>
  );
}
