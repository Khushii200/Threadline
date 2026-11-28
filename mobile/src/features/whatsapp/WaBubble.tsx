import React from 'react';
import { Image, Linking, Pressable, Text as RNText, View } from 'react-native';
import { router, type Href } from 'expo-router';
import type { WaMessage, WaRow } from '@/domain/types';
import { fonts } from '@/theme/tokens';
import { Icon } from '@/ui';
import type { WaPalette } from './palette';

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/** WhatsApp-style formatting: *bold*, _italic_ and tappable links. */
function Rich({ text, p }: { text: string; p: WaPalette }) {
  const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_|https?:\/\/\S+)/g).filter(Boolean);
  return (
    <RNText style={{ fontFamily: fonts.sans, fontSize: 15, lineHeight: 21, color: p.text }}>
      {parts.map((s, i) => {
        if (/^\*[^*]+\*$/.test(s)) return <RNText key={i} style={{ fontFamily: fonts.sansSemiBold }}>{s.slice(1, -1)}</RNText>;
        if (/^_[^_]+_$/.test(s)) return <RNText key={i} style={{ fontStyle: 'italic' }}>{s.slice(1, -1)}</RNText>;
        if (/^https?:\/\//.test(s)) return <RNText key={i} style={{ color: p.link, textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => openUrl(s)}>{s}</RNText>;
        return s;
      })}
    </RNText>
  );
}

/** Links to this app's own pages open inside it; anything else opens in the browser. */
function openUrl(url: string) {
  const loc = (globalThis as { location?: { origin?: string } }).location;
  const base = process.env.EXPO_PUBLIC_BASE_URL ?? '';
  if (loc?.origin && url.startsWith(loc.origin)) {
    const path = url.slice(loc.origin.length).replace(new RegExp(`^${base}`), '') || '/';
    router.push(path as Href);
  } else Linking.openURL(url).catch(() => undefined);
}

export function WaBubble({ m, p, busy, onTap, onList }: { m: WaMessage; p: WaPalette; busy: boolean; onTap: (id: string, title: string) => void; onList: (m: WaMessage) => void }) {
  const mine = m.dir === 'in';
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '86%', minWidth: 120, gap: 3, marginVertical: 3 }}>
      <View
        style={{
          backgroundColor: mine ? p.mine : p.theirs, borderRadius: 10, paddingHorizontal: 9, paddingTop: 6, paddingBottom: 5, gap: 4,
          borderTopRightRadius: mine ? 2 : 10, borderTopLeftRadius: mine ? 10 : 2,
          shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 1, shadowOffset: { width: 0, height: 1 }, elevation: 1,
        }}
      >
        {m.images?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginHorizontal: -5, marginTop: -2 }}>
            {m.images.map((uri) => (
              <Image key={uri} source={{ uri }} accessibilityLabel={mine ? 'Photo you sent' : 'Photo'} style={{ width: m.images!.length > 1 ? 118 : 240, height: m.images!.length > 1 ? 118 : 180, borderRadius: 7, backgroundColor: p.imageBg }} />
            ))}
          </View>
        ) : null}
        {m.text ? <Rich text={m.text} p={p} /> : null}
        <View style={{ flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', gap: 3 }}>
          <RNText style={{ fontFamily: fonts.sans, fontSize: 11, color: p.meta }}>{time(m.createdAt)}</RNText>
          {mine ? <Icon name="done_all" size={15} tint={p.tick} /> : null}
        </View>
      </View>
      {m.buttons?.map((b) => (
        <ChoiceButton key={b.id} label={b.title} p={p} disabled={busy} onPress={() => onTap(b.id, b.title)} />
      ))}
      {m.list ? <ChoiceButton label={m.list.button} icon p={p} disabled={busy} onPress={() => onList(m)} /> : null}
    </View>
  );
}

function ChoiceButton({ label, p, disabled, onPress, icon }: { label: string; p: WaPalette; disabled: boolean; onPress: () => void; icon?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', minHeight: 40, paddingHorizontal: 10, borderRadius: 10, backgroundColor: pressed ? p.buttonPressed : p.theirs, opacity: disabled ? 0.6 : 1 })}
    >
      {icon ? <Icon name="view_list" size={18} tint={p.button} /> : null}
      <RNText style={{ fontFamily: fonts.sansMedium, fontSize: 15, color: p.button }}>{label}</RNText>
    </Pressable>
  );
}

export function ListRows({ rows, p, onPick }: { rows: WaRow[]; p: WaPalette; onPick: (r: WaRow) => void }) {
  return (
    <View>
      {rows.map((r) => (
        <Pressable key={r.id} accessibilityRole="button" onPress={() => onPick(r)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: p.divider, opacity: pressed ? 0.6 : 1 })}>
          <View style={{ flex: 1, gap: 2 }}>
            <RNText style={{ fontFamily: fonts.sansMedium, fontSize: 16, color: p.sheetText }}>{r.title}</RNText>
            {r.description ? <RNText style={{ fontFamily: fonts.sans, fontSize: 13, color: p.meta }}>{r.description}</RNText> : null}
          </View>
          <Icon name="radio_button_unchecked" size={22} tint={p.meta} />
        </Pressable>
      ))}
    </View>
  );
}
