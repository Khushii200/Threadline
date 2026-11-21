import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { postToCircle, saveAnswer, type FeedItem } from '@/data/api/designer';
import { errorMessage, useAction } from '@/data/hooks';
import { relativeTime } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Avatar, Badge, Button, Icon, Text, TextField, useToast } from '@/ui';

const KIND = { ask: { label: 'Asks', icon: 'help' }, vouch: { label: 'Vouched', icon: 'handshake' }, new_maker: { label: 'Added a maker', icon: 'person_add' }, answer: { label: 'Answered', icon: 'chat' } } as const;

/** A post in a circle feed: asks get answers inline; any answer can be saved to My Book. */
export function FeedPost({ item, canReply }: { item: FeedItem; canReply: boolean }) {
  const { colors } = useTheme();
  const toast = useToast();
  const [replying, setReplying] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const reply = useAction(() => postToCircle(item.post.circleId, text, { parentId: item.post.id }));
  const save = useAction(saveAnswer);
  const k = KIND[item.post.kind];
  return (
    <View style={{ gap: 8, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Avatar name={item.author.name} size={32} />
        <View style={{ flex: 1 }}>
          <Text role="titleSmall">{item.author.name} <Text role="bodySmall" color="onSurfaceVariant">{item.author.detail}</Text></Text>
          <Text role="labelSmall" color="outline">{item.circle.name} · {relativeTime(item.post.createdAt)}</Text>
        </View>
        <Badge label={k.label} icon={k.icon} tone={item.post.kind === 'ask' ? 'spark' : 'secondary'} />
      </View>
      <Text role="bodyMedium">{item.post.body}</Text>
      {item.maker ? (
        <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/maker/[id]', params: { id: item.maker!.id } })} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Icon name="storefront" size={16} color="primary" />
          <Text role="labelLarge" color="primary" style={{ textDecorationLine: 'underline' }}>{item.maker.businessName}</Text>
        </Pressable>
      ) : null}
      {item.answers.map((a) => (
        <View key={a.post.id} style={{ marginLeft: 12, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: colors.outlineVariant, gap: 4 }}>
          <Text role="bodySmall"><Text role="labelMedium">{a.author.name}: </Text>{a.post.body}</Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {a.maker ? <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/maker/[id]', params: { id: a.maker!.id } })}><Text role="labelMedium" color="primary" style={{ textDecorationLine: 'underline' }}>{a.maker.businessName}</Text></Pressable> : null}
            <Pressable accessibilityRole="button" onPress={() => save.mutate(a.post.id, { onSuccess: (on) => toast.show(on ? 'Answer saved to My Book' : 'Removed from My Book'), onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) })}>
              <Text role="labelMedium" color="primary" style={{ textDecorationLine: 'underline' }}>Save answer</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {canReply && item.post.kind === 'ask' ? (
        replying ? (
          <View style={{ gap: 8 }}>
            <TextField label="Your answer" multiline value={text} onChangeText={(t) => { setText(t); setError(undefined); }} error={error} placeholder="Name the maker and what they are good at." />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Cancel" variant="text" size="sm" onPress={() => setReplying(false)} />
              <Button label="Post answer" variant="tonal" size="md" loading={reply.isPending} onPress={() => reply.mutate(undefined, { onSuccess: () => { setReplying(false); setText(''); toast.show('Answer posted'); }, onError: (e) => setError(errorMessage(e)) })} />
            </View>
          </View>
        ) : <Button label="Answer" variant="text" size="sm" icon="chat" onPress={() => setReplying(true)} />
      ) : null}
    </View>
  );
}
