import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getMaterial, requestSwatch, toggleFollow, toggleSave } from '@/data/api/designer';
import { errorMessage, useAction } from '@/data/hooks';
import { formatINR } from '@/domain/money';
import { BottomSheet, Button, Card, ErrorState, IconButton, KeyValue, ListRow, Notice, Screen, SectionHeader, SkeletonCard, Swatch, Text, TextField, TopBar, useToast } from '@/ui';

export default function MaterialPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const q = useQuery({ queryKey: ['material', id], queryFn: () => getMaterial(id) });
  const save = useAction(() => toggleSave('material', id));
  const follow = useAction(() => toggleFollow('material', id));
  const swatch = useAction(({ note }: { note: string }) => requestSwatch(id, note));
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  if (q.isLoading) return <Screen name="material" header={<TopBar />}><SkeletonCard lines={4} /></Screen>;
  if (q.isError || !q.data) return <Screen name="material" header={<TopBar />}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const { material: m, saved, following, supplier, relatedMakers } = q.data;
  const err = (e: unknown) => toast.show(errorMessage(e), { kind: 'error' });
  return (
    <Screen name="material" header={<TopBar title={m.name} actions={<IconButton icon="bookmark" filled={saved} color={saved ? 'primary' : 'onSurface'} label={saved ? 'Remove from My Book' : 'Save to My Book'} onPress={() => save.mutate(undefined, { onSuccess: (on) => toast.show(on ? 'Saved to My Book' : 'Removed from My Book'), onError: err })} />} />}
      footer={<Button label="Request a swatch" size="lg" icon="texture" disabled={!supplier} onPress={() => setOpen(true)} />}>
      <Swatch tone={m.tone} seed={m.id} motif="plain" height={180} label={m.name} />
      <Text role="headlineSmall">{m.name}</Text>
      {m.description ? <Text role="bodyMedium" color="onSurfaceVariant">{m.description}</Text> : null}
      <Card>
        <KeyValue k="Fibre" v={m.fibre} />
        {m.weave ? <KeyValue k="Weave" v={m.weave} /> : null}
        {m.gsm ? <KeyValue k="Weight" v={`${m.gsm} GSM`} mono /> : null}
        <KeyValue k="From" v={m.originCity} />
        <KeyValue k="Listed price" v={`${formatINR(m.priceMinPaise)} to ${formatINR(m.priceMaxPaise)} / ${m.priceUnit}`} mono />
        <Text role="bodySmall" color="onSurfaceVariant">The supplier’s listed range. The final price comes in a quote.</Text>
      </Card>
      <Button label={following ? 'Following this fabric' : 'Follow this fabric'} variant="outlined" size="sm" icon={following ? 'check' : 'add'} onPress={() => follow.mutate(undefined, { onSuccess: (on) => toast.show(on ? 'You will see new makers and swatches for this fabric' : 'Unfollowed'), onError: err })} />
      {!supplier ? <Notice tone="info">No supplier on Threadline stocks this yet. Ask your circle who does.</Notice> : null}
      {relatedMakers.length ? (
        <>
          <SectionHeader title="Makers who work with it" subtitle={`Supplier and makers in ${m.originCity}`} />
          {relatedMakers.map((mk) => <ListRow key={mk.id} icon="storefront" title={mk.businessName} subtitle={`${mk.crafts[0]} · ${mk.city}${mk.id === supplier?.id ? ' · supplier' : ''}`} onPress={() => router.push({ pathname: '/maker/[id]', params: { id: mk.id } })} />)}
        </>
      ) : null}
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={`Swatch of ${m.name}`} footer={
        <Button label={`Send request to ${supplier?.businessName ?? ''}`} size="lg" commits loading={swatch.isPending} onPress={() => swatch.mutate({ note }, {
          onSuccess: (cid) => { setOpen(false); setNote(''); toast.show('Swatch request sent', { action: { label: 'Open chat', onPress: () => router.push({ pathname: '/chat/[id]', params: { id: cid } }) } }); },
          onError: (e) => setError(errorMessage(e)),
        })} />
      }>
        <Text role="bodyMedium" color="onSurfaceVariant">The supplier replies in Messages with cost and courier time. Nothing is charged here.</Text>
        <TextField label="What is it for?" multiline value={note} onChangeText={(t) => { setNote(t); setError(undefined); }} error={error} placeholder="e.g. Testing block print on 60s mul for a kurta run of 100." />
      </BottomSheet>
    </Screen>
  );
}
