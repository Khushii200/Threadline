import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getConversation, markConversationRead, sendMessage } from '@/data/api/messages';
import { errorMessage, useAction } from '@/data/hooks';
import { relativeTime } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, layout, radius } from '@/theme/tokens';
import { ErrorState, IconButton, Notice, SkeletonCard, Text, TopBar, Button } from '@/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ['chat', id], queryFn: () => getConversation(id) });
  const send = useAction(({ text }: { text: string }) => sendMessage(id, text));
  const read = useAction(markConversationRead);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Mark read only while there is something unread, so this never loops.
  useEffect(() => { if (q.data && q.data.unread > 0 && !read.isPending) read.mutate(id); }, [q.data?.unread]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => {
    if (!text.trim()) return;
    send.mutate({ text }, { onSuccess: () => { setText(''); setError(undefined); setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50); }, onError: (e) => setError(errorMessage(e)) });
  };

  if (q.isError) return <View style={{ flex: 1, backgroundColor: colors.surface }}><TopBar /><View style={{ padding: 16 }}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></View></View>;
  const c = q.data;
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <TopBar title={c?.otherName ?? ''} subtitle={c ? (c.orderCode ? `Order ${c.orderCode}` : c.otherDetail) : undefined} actions={c && !c.orderCode ? <Button label="View page" variant="text" size="sm" onPress={() => router.push({ pathname: '/maker/[id]', params: { id: c.conversation.makerId } })} /> : undefined} />
      <ScrollView ref={scroll} contentContainerStyle={{ padding: layout.screenMargin, gap: 8, maxWidth: layout.maxContentWidth, width: '100%', alignSelf: 'center' }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        {!c ? <SkeletonCard /> : (
          <>
            {!c.orderCode ? <Notice tone="info" icon="shield">Phone numbers stay hidden until you book. Payment is only protected inside Threadline.</Notice> : null}
            {!c.messages.length ? <Text role="bodyMedium" color="onSurfaceVariant" align="center">Ask anything before you book: fabric, timelines, minimums.</Text> : null}
            {c.messages.map((m) => {
              const mine = m.senderProfileId === c.me;
              return (
                <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', gap: 2 }}>
                  <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.lg, borderBottomRightRadius: mine ? radius.xs : radius.lg, borderBottomLeftRadius: mine ? radius.lg : radius.xs, backgroundColor: mine ? colors.primary : colors.surfaceContainerHigh }}>
                    <Text role="bodyMedium" style={{ color: mine ? colors.onPrimary : colors.onSurface }}>{m.body}</Text>
                  </View>
                  <Text role="labelSmall" color="outline" align={mine ? 'right' : 'left'}>{relativeTime(m.createdAt)}{mine && m.readAt ? ' · read' : ''}</Text>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
      {error ? <View style={{ paddingHorizontal: 16 }}><Notice tone="error" icon="error">{error}</Notice></View> : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 8, paddingBottom: Math.max(insets.bottom, 8), borderTopWidth: 1, borderTopColor: colors.outlineVariant, backgroundColor: colors.surfaceContainerLow }}>
        <TextInput
          value={text}
          onChangeText={(t) => { setText(t); setError(undefined); }}
          placeholder="Message"
          placeholderTextColor={colors.outline}
          multiline
          accessibilityLabel="Message"
          style={{ flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.xl, backgroundColor: colors.surfaceContainerLowest, color: colors.onSurface, fontFamily: fonts.sans, fontSize: 16, outlineWidth: 0 }}
        />
        <IconButton icon="send" label="Send message" color="primary" onPress={submit} disabled={!text.trim() || send.isPending} />
      </View>
    </View>
  );
}
