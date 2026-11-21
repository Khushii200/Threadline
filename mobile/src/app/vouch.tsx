import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getMaker, inviteAndVouch, vouchCandidates, vouchForMaker } from '@/data/api/designer';
import { errorMessage, useAction, useSession } from '@/data/hooks';
import { CRAFTS, VOUCH_STRENGTHS } from '@/domain/catalog';
import type { MakerProfile } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Badge, Button, Card, ChipGroup, EmptyState, Icon, Notice, Screen, SearchBar, Segmented, Text, TextField, TopBar, TrustChip, useToast } from '@/ui';

/** Vouch a maker you already work with (IA flow 11). Real names, labelled, limited, never for yourself. */
export default function Vouch() {
  const { colors } = useTheme();
  const toast = useToast();
  const { makerId, from } = useLocalSearchParams<{ makerId?: string; from?: string }>();
  const { data: session } = useSession();
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<MakerProfile | null>(null);
  const [line, setLine] = useState('');
  const [strengths, setStrengths] = useState<string[]>([]);
  const [invite, setInvite] = useState({ businessName: '', craft: '', city: '', phone: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<{ name: string; external: boolean; claim?: boolean } | null>(null);

  const preset = useQuery({ queryKey: ['maker', makerId], queryFn: () => getMaker(makerId!), enabled: !!makerId });
  const target = picked ?? preset.data?.maker ?? null;
  const list = useQuery({ queryKey: ['vouch-candidates', q], queryFn: () => vouchCandidates(q), enabled: !makerId && mode === 'existing' });
  const vouchExisting = useAction(() => vouchForMaker(target!.id, { line, strengths }));
  const vouchNew = useAction(() => inviteAndVouch(invite, { line, strengths }));

  const fail = (e: unknown) => {
    const msg = errorMessage(e);
    if (/line/i.test(msg)) setErrors({ line: msg });
    else if (/number/i.test(msg)) setErrors({ phone: msg });
    else if (/city/i.test(msg)) setErrors({ city: msg });
    else if (/name/i.test(msg)) setErrors({ businessName: msg });
    else if (/what they do/i.test(msg)) setErrors({ craft: msg });
    else toast.show(msg, { kind: 'error' });
  };
  const submit = () => {
    setErrors({});
    if (mode === 'existing' || makerId) {
      if (!target) return toast.show('Pick the maker first.', { kind: 'error' });
      vouchExisting.mutate(undefined, { onSuccess: (v) => setDone({ name: target.businessName, external: v.kind === 'external' }), onError: fail });
    } else {
      vouchNew.mutate(undefined, { onSuccess: () => setDone({ name: invite.businessName, external: true, claim: true }), onError: fail });
    }
  };

  const me = session?.activeDesigner;
  if (done) {
    return (
      <Screen name="vouch-done" header={<TopBar title="Vouch added" back={false} />} footer={<>
        <Button label={from === 'onboarding' ? 'Back to setup' : 'Done'} size="lg" onPress={() => router.back()} />
        <Button label="Vouch for another maker" variant="text" fullWidth onPress={() => { setDone(null); setPicked(null); setLine(''); setStrengths([]); setInvite({ businessName: '', craft: '', city: '', phone: '' }); }} />
      </>}>
        <EmptyState pose="love" title={`You vouched for ${done.name}`} body="This is what your circle sees. It ranks this maker higher in their shortlists." />
        <Card tone="surfaceContainerLowest" outlined>
          <Text role="titleSmall">{done.name}</Text>
          <Text role="bodyMedium">“{line}”</Text>
          <Text role="bodySmall" color="onSurfaceVariant">{me?.displayName}{me?.studioName ? `, ${me.studioName}` : ''}{me?.city ? `, ${me.city}` : ''}</Text>
          <TrustChip kind={done.external ? 'outside' : 'order_backed'} compact />
        </Card>
        {done.claim ? <Notice tone="info" icon="send" title="Invite ready">{`${done.name} will get a WhatsApp invite to claim their page once messaging is connected. They start with a New label. (In this demo nothing is sent.)`}</Notice> : null}
      </Screen>
    );
  }

  const busy = vouchExisting.isPending || vouchNew.isPending;
  return (
    <Screen name="vouch" header={<TopBar title="Vouch for a maker" />} footer={<Button label="Add vouch" size="lg" commits loading={busy} onPress={submit} disabled={mode === 'existing' && !target} />}>
      <Text role="bodyMedium" color="onSurfaceVariant">Vouch for a tailor, printer or fabric shop you have actually worked with. Your name appears with it.</Text>
      {!makerId ? <Segmented value={mode} onChange={(m) => { setMode(m); setErrors({}); }} options={[{ key: 'existing', label: 'On Threadline' }, { key: 'new', label: 'Not on it yet' }]} /> : null}

      {mode === 'existing' || makerId ? (
        target ? (
          <Card tone="secondaryContainer">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="storefront" color="onSecondaryContainer" />
              <View style={{ flex: 1 }}>
                <Text role="titleSmall" color="onSecondaryContainer">{target.businessName}</Text>
                <Text role="bodySmall" color="onSecondaryContainer">{target.crafts.join(', ')} · {target.city}</Text>
              </View>
              {!makerId ? <Button label="Change" variant="text" size="sm" onPress={() => setPicked(null)} /> : null}
            </View>
          </Card>
        ) : (
          <>
            <SearchBar value={q} onChangeText={setQ} placeholder="Search by name, craft or city" />
            {(list.data ?? []).map(({ maker, alreadyVouched }) => (
              <Pressable key={maker.id} accessibilityRole="button" disabled={alreadyVouched} onPress={() => setPicked(maker)}
                style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: radius.md, backgroundColor: pressed ? colors.surfaceContainer : colors.surfaceContainerLow, opacity: alreadyVouched ? 0.6 : 1 })}>
                <View style={{ flex: 1 }}>
                  <Text role="titleSmall">{maker.businessName}</Text>
                  <Text role="bodySmall" color="onSurfaceVariant">{maker.crafts.slice(0, 2).join(', ')} · {maker.city}</Text>
                </View>
                {alreadyVouched ? <Badge label="Vouched" icon="check" tone="secondary" /> : <Icon name="chevron_right" color="onSurfaceVariant" />}
              </Pressable>
            ))}
            {list.data && !list.data.length ? <Text role="bodySmall" color="onSurfaceVariant">No maker matches. Switch to “Not on it yet” to add them.</Text> : null}
          </>
        )
      ) : (
        <>
          <TextField label="Their name or business" value={invite.businessName} onChangeText={(t) => setInvite({ ...invite, businessName: t })} error={errors.businessName} />
          <Text role="labelLarge">What they do</Text>
          <ChipGroup options={CRAFTS.slice(0, 14)} value={invite.craft ? [invite.craft] : []} onChange={(v) => setInvite({ ...invite, craft: v[v.length - 1] ?? '' })} multi={false} />
          {errors.craft ? <Text role="bodySmall" color="error">{errors.craft}</Text> : null}
          <TextField label="City" value={invite.city} onChangeText={(t) => setInvite({ ...invite, city: t })} error={errors.city} />
          <TextField label="Their mobile number" prefix="+91" mono keyboardType="phone-pad" value={invite.phone} onChangeText={(t) => setInvite({ ...invite, phone: t })} error={errors.phone} helper="Used only to invite them to claim their page. Never shown to anyone." />
        </>
      )}

      <TextField label="Your vouch, in one line" multiline value={line} onChangeText={(t) => { setLine(t); setErrors({}); }} maxLength={280} error={errors.line} helper="Say what they are good at and what to watch for." placeholder="e.g. Matched my swatch on the second strike." />
      <Text role="labelLarge">What are they good at?</Text>
      <ChipGroup options={VOUCH_STRENGTHS} value={strengths} onChange={(v) => setStrengths(v.slice(0, 4))} />
      <Notice tone="info" icon="handshake">Without a Threadline order together, this vouch is labelled “worked together outside Threadline”. It becomes order-backed after your first order with them.</Notice>
    </Screen>
  );
}
