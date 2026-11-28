import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text as RNText, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { signOut, switchProfile } from '@/data/api/auth';
import { errorMessage, resetAfterSignOut, useAction, useSession } from '@/data/hooks';
import { waSend, waStart, waThread, type WaInput } from '@/data/whatsapp/bot';
import type { WaMessage } from '@/domain/types';
import { pickPhotos } from '@/features/maker/useUpload';
import { ListRows, WaBubble } from '@/features/whatsapp/WaBubble';
import { waDark, waLight } from '@/features/whatsapp/palette';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { BottomSheet, Button, ErrorState, Icon, Mascot, Text, useToast } from '@/ui';

type Row = { kind: 'msg'; m: WaMessage } | { kind: 'day'; label: string; key: string };

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * Makers use Threadline on WhatsApp, not in an app. This screen previews that conversation:
 * the assistant, buttons and lists behave as they will on WhatsApp, driven by the same rules.
 */
export default function WhatsAppChat() {
  const { scheme } = useTheme();
  const p = scheme === 'dark' ? waDark : waLight;
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const toast = useToast();
  const { data: session } = useSession();
  const q = useQuery({ queryKey: ['wa-thread'], queryFn: waThread });
  const send = useAction(waSend);
  const start = useAction(waStart);
  const out = useAction(signOut);
  const sw = useAction(switchProfile);
  const [draft, setDraft] = useState('');
  const [list, setList] = useState<WaMessage | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [about, setAbout] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (q.data && !q.data.messages.length && !started.current) { started.current = true; start.mutate(undefined); }
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps

  // New messages: jump to the newest, as a chat app does after you send or tap something.
  const listRef = useRef<FlatList<Row>>(null);
  const count = q.data?.messages.length ?? 0;
  useEffect(() => { if (count) listRef.current?.scrollToOffset({ offset: 0, animated: true }); }, [count]);

  const rows = useMemo<Row[]>(() => {
    const r: Row[] = [];
    let last = '';
    for (const m of q.data?.messages ?? []) {
      const l = dayLabel(m.createdAt);
      if (l !== last) { r.push({ kind: 'day', label: l, key: `d-${m.id}` }); last = l; }
      r.push({ kind: 'msg', m });
    }
    return r.reverse(); // inverted list: newest at the bottom
  }, [q.data?.messages]);

  const busy = send.isPending || start.isPending;
  const post = (input: WaInput) => send.mutate(input, { onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) });
  const submit = () => { const t = draft.trim(); if (!t || busy) return; setDraft(''); post({ text: t }); };
  const attach = async () => {
    try {
      const photos = await pickPhotos(5);
      if (!photos.length) return;
      const caption = draft.trim();
      setDraft('');
      post({ photos: photos.map((x) => x.uri), text: caption || undefined });
    } catch (e) { toast.show(errorMessage(e) || 'Could not open your photos.', { kind: 'error' }); }
  };
  const designer = session?.designers[0];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: p.wallpaper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Header, as a WhatsApp business chat */}
      <View style={{ backgroundColor: p.header, paddingTop: insets.top + 8, paddingBottom: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#FEF6EE', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <Mascot pose="head" height={30} label="" />
        </View>
        <View style={{ flex: 1 }}>
          <RNText style={{ fontFamily: fonts.sansSemiBold, fontSize: 17, color: p.onHeader }} accessibilityRole="header">Threadline</RNText>
          <RNText style={{ fontFamily: fonts.sans, fontSize: 13, color: p.onHeader, opacity: 0.85 }}>{busy ? 'typing…' : 'Business account · WhatsApp'}</RNText>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Chat options" hitSlop={10} onPress={() => setMenuOpen(true)} style={{ padding: 6 }}>
          <Icon name="more_vert" tint={p.onHeader} />
        </Pressable>
      </View>

      {q.isError ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 16 }}><ErrorState body={errorMessage(q.error)} onRetry={() => q.refetch()} /></View>
      ) : (
        <FlatList
          ref={listRef}
          inverted
          data={rows}
          keyExtractor={(r) => (r.kind === 'msg' ? r.m.id : r.key)}
          contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 10 }}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => item.kind === 'day' ? (
            <View style={{ alignSelf: 'center', backgroundColor: p.theirs, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, marginVertical: 8 }}>
              <RNText style={{ fontFamily: fonts.sansMedium, fontSize: 12, color: p.meta }}>{item.label}</RNText>
            </View>
          ) : (
            <WaBubble m={item.m} p={p} busy={busy} onTap={(id, title) => post({ payload: id, title })} onList={setList} />
          )}
          ListFooterComponent={
            <Pressable accessibilityRole="button" onPress={() => setAbout(true)} style={{ alignSelf: 'center', maxWidth: 330, backgroundColor: p.system, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 6, flexDirection: 'row', gap: 6 }}>
              <Icon name="lock" size={14} tint={p.systemText} />
              <RNText style={{ flex: 1, fontFamily: fonts.sans, fontSize: 12, lineHeight: 17, color: p.systemText, textAlign: 'center' }}>
                Demo of the Threadline WhatsApp chat for makers. Nothing here is sent to WhatsApp. Tap to learn more.
              </RNText>
            </Pressable>
          }
        />
      )}

      {/* Composer */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingHorizontal: 8, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 8) }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', backgroundColor: p.composer, borderRadius: 24, paddingLeft: 6, paddingRight: 4, minHeight: 48 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Menu" hitSlop={6} disabled={busy} onPress={() => post({ text: 'menu' })} style={{ padding: 10 }}>
            <Icon name="view_list" size={22} tint={p.meta} />
          </Pressable>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={submit}
            placeholder="Message"
            placeholderTextColor={p.meta}
            accessibilityLabel="Message"
            multiline
            blurOnSubmit
            returnKeyType="send"
            style={{ flex: 1, fontFamily: fonts.sans, fontSize: 16, color: p.text, paddingVertical: 13, maxHeight: 120, outlineStyle: 'none' } as never}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send photos" hitSlop={6} disabled={busy} onPress={attach} style={{ padding: 10 }}>
            <Icon name="photo_camera" size={22} tint={p.meta} />
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          disabled={!draft.trim() || busy}
          onPress={submit}
          style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: p.send, alignItems: 'center', justifyContent: 'center', opacity: !draft.trim() || busy ? 0.55 : pressed ? 0.8 : 1 })}
        >
          <Icon name="send" size={22} color="onPrimary" />
        </Pressable>
      </View>

      <BottomSheet visible={!!list} onClose={() => setList(null)} title={list?.list?.button}>
        {list?.list ? <ListRows rows={list.list.rows} p={p} onPick={(r) => { setList(null); post({ payload: r.id, title: r.title }); }} /> : null}
      </BottomSheet>

      <BottomSheet visible={menuOpen} onClose={() => setMenuOpen(false)} title="Threadline on WhatsApp">
        <Button label="How this works" variant="outlined" icon="info" fullWidth onPress={() => { setMenuOpen(false); setAbout(true); }} />
        {designer ? (
          <Button label={`Switch to designer profile (${designer.displayName})`} variant="outlined" icon="swap_horiz" fullWidth loading={sw.isPending}
            onPress={() => sw.mutate(designer.id, { onSuccess: async () => { setMenuOpen(false); await qc.invalidateQueries(); router.replace('/'); }, onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) })} />
        ) : null}
        <Button label="Sign out" variant="text" icon="logout" fullWidth loading={out.isPending}
          onPress={() => out.mutate(undefined, { onSuccess: () => { setMenuOpen(false); resetAfterSignOut(qc); router.replace('/welcome'); } })} />
      </BottomSheet>

      <BottomSheet visible={about} onClose={() => setAbout(false)} title="How makers use Threadline" footer={<Button label="Got it" size="lg" onPress={() => setAbout(false)} />}>
        <Text role="bodyMedium">Makers do not install an app. Everything reaches them on WhatsApp, and they reply with buttons, numbers, text and photos:</Text>
        {[
          'New requests from designers, with the brief and why it reached them',
          'Quotes, built one question at a time, with what they receive in full',
          'Each order step: confirm, count fabric, send sample photos, updates, dispatch',
          'Every payment released, and their totals any time',
          'Messages from designers, problems and change requests to answer',
        ].map((l) => <View key={l} style={{ flexDirection: 'row', gap: 8 }}><Icon name="check" size={18} color="secondary" /><Text role="bodyMedium" style={{ flex: 1 }}>{l}</Text></View>)}
        <Text role="bodySmall" color="onSurfaceVariant">This screen is a demo. Going live needs a WhatsApp Business number connected to Threadline; the conversation is already built within WhatsApp’s limits (3 buttons, 10-row lists).</Text>
      </BottomSheet>
    </KeyboardAvoidingView>
  );
}
