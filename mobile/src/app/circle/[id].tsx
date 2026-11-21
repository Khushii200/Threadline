import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getCircle, joinCircle, leaveCircle, postToCircle } from '@/data/api/designer';
import { errorMessage, useAction } from '@/data/hooks';
import { FeedPost } from '@/features/designer/FeedPost';
import { Avatar, Button, ConfirmDialog, ErrorState, ListRow, Screen, SectionHeader, Segmented, SkeletonCard, Text, TextField, TopBar, useToast } from '@/ui';

export default function CirclePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const q = useQuery({ queryKey: ['circle', id], queryFn: () => getCircle(id) });
  const join = useAction(joinCircle);
  const leave = useAction(leaveCircle);
  const ask = useAction(({ body }: { body: string }) => postToCircle(id, body));
  const [tab, setTab] = useState<'feed' | 'makers' | 'members'>('feed');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string>();
  const [confirmLeave, setConfirmLeave] = useState(false);
  if (q.isLoading) return <Screen name="circle" header={<TopBar />}><SkeletonCard /></Screen>;
  if (q.isError || !q.data) return <Screen name="circle" header={<TopBar />}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const c = q.data;
  const err = (e: unknown) => toast.show(errorMessage(e), { kind: 'error' });
  return (
    <Screen name="circle" header={<TopBar title={c.circle.name} subtitle={`${c.members} members`} actions={c.isMember ? <Button label="Leave" variant="text" size="sm" onPress={() => setConfirmLeave(true)} /> : undefined} />}>
      {c.circle.description ? <Text role="bodyMedium" color="onSurfaceVariant">{c.circle.description}</Text> : null}
      {!c.isMember ? <Button label="Join this circle" size="lg" onPress={() => join.mutate(c.circle.id, { onSuccess: () => toast.show(`Joined ${c.circle.name}`), onError: err })} loading={join.isPending} /> : null}
      <Segmented value={tab} onChange={setTab} options={[{ key: 'feed', label: 'Feed' }, { key: 'makers', label: 'Makers' }, { key: 'members', label: 'Members' }]} />
      {tab === 'feed' && (
        c.isMember ? (
          <>
            <TextField label={`Ask ${c.circle.name}`} multiline value={body} onChangeText={(t) => { setBody(t); setError(undefined); }} error={error} helper="Name the craft, the city and the quantity. Makers in the circle can answer too." placeholder="e.g. Who does small-run pleating near Pune? 40 skirts." />
            <Button label="Ask the circle" variant="tonal" icon="send" loading={ask.isPending} onPress={() => ask.mutate({ body }, { onSuccess: () => { setBody(''); toast.show('Question posted'); }, onError: (e) => setError(errorMessage(e)) })} />
            {c.feed.length ? c.feed.map((f) => <FeedPost key={f.post.id} item={f} canReply />) : <Text role="bodyMedium" color="onSurfaceVariant">No posts yet. Start with a question.</Text>}
          </>
        ) : <Text role="bodyMedium" color="onSurfaceVariant">Join to see questions and vouches from this circle.</Text>
      )}
      {tab === 'makers' && (
        <>
          <SectionHeader title="Makers this circle vouches for" />
          {c.recommended.length ? c.recommended.map((r) => (
            <ListRow key={r.maker.id} icon="storefront" title={r.maker.businessName} subtitle={`Vouched by ${r.vouchers.slice(0, 3).join(', ')}${r.vouchers.length > 3 ? ` +${r.vouchers.length - 3}` : ''}`} onPress={() => router.push({ pathname: '/maker/[id]', params: { id: r.maker.id } })} />
          )) : <Text role="bodyMedium" color="onSurfaceVariant">No vouches in this circle yet.</Text>}
        </>
      )}
      {tab === 'members' && c.members.map((m) => (
        <View key={m.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 48 }}>
          <Avatar name={m.name} size={32} tone={m.kind === 'maker' ? 'secondary' : 'primary'} />
          <View style={{ flex: 1 }}>
            <Text role="bodyLarge">{m.name}</Text>
            <Text role="bodySmall" color="onSurfaceVariant">{m.detail}</Text>
          </View>
        </View>
      ))}
      <ConfirmDialog visible={confirmLeave} title={`Leave ${c.circle.name}?`} body="Their vouches will stop ranking makers for you. You can rejoin with the code." confirmLabel="Leave circle" destructive onCancel={() => setConfirmLeave(false)}
        onConfirm={() => leave.mutate(c.circle.id, { onSuccess: () => { setConfirmLeave(false); toast.show(`Left ${c.circle.name}`); router.back(); }, onError: err })} />
    </Screen>
  );
}
