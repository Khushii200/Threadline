import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { circlesOverview, joinCircle } from '@/data/api/designer';
import { errorMessage, useAction } from '@/data/hooks';
import { FeedPost } from '@/features/designer/FeedPost';
import { AppHeader } from '@/features/shell/AppHeader';
import { BottomSheet, Button, Card, EmptyState, ErrorState, Icon, Mono, Screen, SectionHeader, SkeletonCard, Text, TextField, useToast } from '@/ui';

export default function Circles() {
  const toast = useToast();
  const q = useQuery({ queryKey: ['circles'], queryFn: circlesOverview });
  const join = useAction(joinCircle);
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();

  const invite = async () => {
    const c = q.data?.mine[0]?.circle;
    try {
      await Share.share({ message: c ? `Join me in ${c.name} on Threadline. Code: ${c.joinCode}` : 'Join me on Threadline, where designers share the makers they trust.' });
    } catch { toast.show('Could not open sharing on this device.', { kind: 'error' }); }
  };

  return (
    <Screen name="circles" header={<AppHeader title="Circles" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Text role="bodyMedium" color="onSurfaceVariant">The people whose word you trust on makers: your batch, your city, your craft. Ask them, see who they vouch for, and keep the answers.</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button label="Vouch for a maker" variant="tonal" icon="handshake" onPress={() => router.push('/vouch')} />
        <Button label="Join with a code" variant="outlined" icon="qr_code_2" onPress={() => setCodeOpen(true)} />
        <Button label="Invite friends" variant="outlined" icon="person_add" onPress={invite} />
      </View>

      {q.isLoading ? <SkeletonCard /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <>
          <SectionHeader title="Your circles" />
          {!q.data!.mine.length ? (
            <EmptyState pose={null} compact title="You are not in a circle yet" body="Join one below or with a code from your batch. Their vouches will rank makers for you." />
          ) : q.data!.mine.map((c) => (
            <Card key={c.circle.id} onPress={() => router.push({ pathname: '/circle/[id]', params: { id: c.circle.id } })} a11yLabel={`${c.circle.name}, ${c.members} members`}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Icon name="groups" color="onSurfaceVariant" />
                <View style={{ flex: 1 }}>
                  <Text role="titleSmall">{c.circle.name}</Text>
                  <Text role="bodySmall" color="onSurfaceVariant">{c.members} members · {c.newVouches} new vouches · {c.openAsks} open questions</Text>
                </View>
                <Icon name="chevron_right" color="onSurfaceVariant" />
              </View>
            </Card>
          ))}

          {q.data!.mine.length ? (
            <Card tone="secondaryContainer">
              <Text role="titleSmall" color="onSecondaryContainer">Circle Pulse · this week</Text>
              <View style={{ flexDirection: 'row', gap: 16 }}>
                <Text role="bodySmall" color="onSecondaryContainer">New vouches <Mono size="monoSmall" color="onSecondaryContainer">{q.data!.mine.reduce((a, c) => a + c.newVouches, 0)}</Mono></Text>
                <Text role="bodySmall" color="onSecondaryContainer">Open questions <Mono size="monoSmall" color="onSecondaryContainer">{q.data!.mine.reduce((a, c) => a + c.openAsks, 0)}</Mono></Text>
              </View>
              <Text role="bodySmall" color="onSecondaryContainer">The Pulse is sent weekly once WhatsApp and email are connected.</Text>
            </Card>
          ) : null}

          <SectionHeader title="Vouches and questions" />
          {q.data!.feed.length ? q.data!.feed.map((f) => <FeedPost key={f.post.id} item={f} canReply />) : (
            <Text role="bodyMedium" color="onSurfaceVariant">Nothing yet. When people in your circles vouch or ask, it shows here.</Text>
          )}

          {q.data!.suggested.length ? (
            <>
              <SectionHeader title="Suggested circles" />
              {q.data!.suggested.map((c) => (
                <Card key={c.circle.id}>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <Text role="titleSmall">{c.circle.name}</Text>
                      <Text role="bodySmall" color="onSurfaceVariant">{c.members} members · {c.reason}</Text>
                    </View>
                    <Button label="Join" variant="tonal" size="sm" onPress={() => join.mutate(c.circle.id, { onSuccess: () => toast.show(`Joined ${c.circle.name}`), onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) })} />
                  </View>
                </Card>
              ))}
            </>
          ) : null}
        </>
      )}

      <BottomSheet visible={codeOpen} onClose={() => setCodeOpen(false)} title="Join with a code" footer={
        <Button label="Join circle" size="lg" loading={join.isPending} onPress={() => join.mutate(code, { onSuccess: (c) => { setCodeOpen(false); setCode(''); toast.show(`Joined ${c.name}`); }, onError: (e) => setError(errorMessage(e)) })} />
      }>
        <TextField label="Circle code" value={code} onChangeText={(t) => { setCode(t.toUpperCase()); setError(undefined); }} autoCapitalize="characters" mono error={error} placeholder="e.g. PUNE26" helper="Ask whoever invited you for the code." />
      </BottomSheet>
    </Screen>
  );
}
