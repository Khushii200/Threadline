import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { circlesOverview, getOnboardingState, joinCircle, myVouches, saveDesignerOnboarding } from '@/data/api/designer';
import { errorMessage, useAction } from '@/data/hooks';
import { CITIES, CRAFTS, DESIGNER_INTENTS, DESIGNER_MAKES, MATERIAL_KINDS } from '@/domain/catalog';
import type { DesignerIntent } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Button, Card, ChipGroup, Icon, Mascot, Notice, RadioRow, Screen, Text, TextField, TopBar, TrustChip, useToast } from '@/ui';

const STEPS = ['You', 'Intent', 'What you make', 'Crafts', 'City', 'Cohort', 'Circles', 'Vouch'] as const;

/** Designer onboarding (IA flow 10). Under a minute; everything after your name can be skipped. */
export default function DesignerOnboarding() {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const state = useQuery({ queryKey: ['onboarding'], queryFn: getOnboardingState });
  const circles = useQuery({ queryKey: ['circles'], queryFn: circlesOverview });
  const vouches = useQuery({ queryKey: ['my-vouches'], queryFn: myVouches });
  const save = useAction(({ payload, finish }: { payload: typeof form; finish: boolean }) => saveDesignerOnboarding(payload, finish));
  const join = useAction(joinCircle);

  const [step, setStep] = useState(0);
  const [error, setError] = useState<string>();
  const [form, setForm] = useState({
    displayName: '', studioName: '', intent: undefined as DesignerIntent | undefined, makes: [] as string[],
    interestCrafts: [] as string[], interestMaterials: [] as string[], city: '', cohortCode: '',
  });
  useEffect(() => {
    const p = state.data?.profile;
    if (p) setForm((f) => ({ ...f, displayName: f.displayName || p.displayName, studioName: f.studioName || p.studioName || '', city: f.city || p.city || '' }));
  }, [state.data]);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => { setForm((f) => ({ ...f, [k]: v })); setError(undefined); };

  const next = (skip = false) => {
    if (step === 0 && form.displayName.trim().length < 2) return setError('Enter your name. Vouches carry real names.');
    const payload = skip && step === 5 ? { ...form, cohortCode: '' } : form;
    if (skip && step === 5) set('cohortCode', '');
    const finish = step === STEPS.length - 1;
    save.mutate({ payload, finish }, {
      onSuccess: async (r) => {
        if (r.joined) toast.show(`Joined ${r.joined.name}. Their vouches now rank makers for you.`);
        if (finish) { await qc.invalidateQueries(); toast.show('You are in. Your feed is built from your picks.'); router.replace('/(designer)/home'); }
        else setStep((s) => s + 1);
      },
      onError: (e) => setError(errorMessage(e)),
    });
  };

  const intro = (title: string, body: string) => (
    <View style={{ gap: 6 }}>
      <Text role="headlineSmall" accessibilityRole="header">{title}</Text>
      <Text role="bodyMedium" color="onSurfaceVariant">{body}</Text>
    </View>
  );

  return (
    <Screen
      name="onboarding"
      header={<TopBar back={step > 0} onBack={() => setStep((s) => Math.max(0, s - 1))} title={`Step ${step + 1} of ${STEPS.length}`} subtitle={STEPS[step]} />}
      footer={
        <>
          <Button label={step === STEPS.length - 1 ? 'Done, take me in' : 'Continue'} size="lg" commits loading={save.isPending} onPress={() => next()} />
          {step > 0 && step < STEPS.length - 1 ? <Button label="Skip for now" variant="text" fullWidth onPress={() => next(true)} disabled={save.isPending} /> : null}
        </>
      }
    >
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }} style={{ flexDirection: 'row', gap: 4 }}>
        {STEPS.map((s, i) => <View key={s} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.primary : colors.surfaceContainerHighest }} />)}
      </View>

      {step === 0 && (
        <>
          <View style={{ alignItems: 'center' }}><Mascot pose="main" height={120} /></View>
          {intro(`Welcome${form.displayName ? `, ${form.displayName.split(' ')[0]}` : ''}`, 'Under a minute. Everything after this can be skipped and changed later.')}
          <TextField label="Your name" value={form.displayName} onChangeText={(t) => set('displayName', t)} autoComplete="name" helper="Shown next to your vouches." />
          <TextField label="Label or studio name" optional value={form.studioName} onChangeText={(t) => set('studioName', t)} placeholder="e.g. Studio Naina" />
        </>
      )}
      {step === 1 && (
        <>
          {intro('What brings you here?', 'This shapes what we show you first.')}
          {DESIGNER_INTENTS.map((i) => <RadioRow key={i.key} label={i.label} selected={form.intent === i.key} onPress={() => set('intent', i.key)} />)}
        </>
      )}
      {step === 2 && (
        <>
          {intro('What do you make?', 'Pick any that fit.')}
          <ChipGroup options={DESIGNER_MAKES} value={form.makes} onChange={(v) => set('makes', v)} />
        </>
      )}
      {step === 3 && (
        <>
          {intro('Fabrics and crafts you love', 'These shape your Work feed and the weekly Circle Pulse.')}
          <Text role="titleSmall">Crafts</Text>
          <ChipGroup options={CRAFTS} value={form.interestCrafts} onChange={(v) => set('interestCrafts', v)} />
          <Text role="titleSmall">Materials</Text>
          <ChipGroup options={MATERIAL_KINDS} value={form.interestMaterials} onChange={(v) => set('interestMaterials', v)} />
        </>
      )}
      {step === 4 && (
        <>
          {intro('Your city', 'Used to rank makers and estimate delivery.')}
          <TextField label="City" value={form.city} onChangeText={(t) => set('city', t)} leadingIcon="location_on" autoComplete="postal-address-locality" />
          <ChipGroup options={CITIES.filter((c) => ['Pune', 'Mumbai', 'Delhi', 'Bengaluru', 'Jaipur', 'Ahmedabad'].includes(c))} value={form.city ? [form.city] : []} onChange={(v) => set('city', v[v.length - 1] ?? '')} multi={false} />
        </>
      )}
      {step === 5 && (
        <>
          {intro('Cohort or invite code', 'Adds you to your batch’s circle, so their vouches rank makers for you.')}
          <TextField label="Code" value={form.cohortCode} onChangeText={(t) => set('cohortCode', t.toUpperCase())} autoCapitalize="characters" placeholder="e.g. NIFTM26" error={error} mono />
          <Notice tone="info">No code? Skip this. You can join circles any time from the Circles tab.</Notice>
        </>
      )}
      {step === 6 && (
        <>
          {intro('Circles you might know', 'The people whose word you trust on makers: your batch, your city, your craft.')}
          {(circles.data?.suggested ?? []).slice(0, 4).map((c) => (
            <Card key={c.circle.id}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Icon name="groups" color="onSurfaceVariant" />
                <View style={{ flex: 1 }}>
                  <Text role="titleSmall">{c.circle.name}</Text>
                  <Text role="bodySmall" color="onSurfaceVariant">{c.members} members · {c.reason}</Text>
                </View>
                <Button label="Join" variant="tonal" size="sm" onPress={() => join.mutate(c.circle.id, { onSuccess: () => toast.show(`Joined ${c.circle.name}`), onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) })} />
              </View>
            </Card>
          ))}
          {(circles.data?.mine ?? []).length ? <Text role="bodySmall" color="onSurfaceVariant">You are in: {circles.data!.mine.map((c) => c.circle.name).join(', ')}</Text> : null}
        </>
      )}
      {step === 7 && (
        <>
          <View style={{ alignItems: 'center' }}><Mascot pose="love" height={110} /></View>
          {intro('Who do you already trust?', 'Vouch for a tailor, printer or fabric shop you have worked with. Your circle sees it, and theirs help you.')}
          {(vouches.data ?? []).map(({ vouch, maker }) => (
            <Card key={vouch.id} tone="surfaceContainerLowest" outlined>
              <Text role="titleSmall">{maker.businessName}</Text>
              <Text role="bodySmall" color="onSurfaceVariant">“{vouch.line}”</Text>
              <TrustChip kind={vouch.kind === 'external' ? 'outside' : 'order_backed'} compact />
            </Card>
          ))}
          <Button label={(vouches.data ?? []).length ? 'Vouch for another maker' : 'Vouch for a maker'} variant="tonal" icon="handshake" fullWidth onPress={() => router.push({ pathname: '/vouch', params: { from: 'onboarding' } })} />
          <View style={{ gap: 6, padding: 12, borderRadius: radius.md, backgroundColor: colors.surfaceContainerHigh }}>
            <Text role="titleSmall">How vouches stay honest</Text>
            {['Your name is on every vouch.', 'Vouches from outside Threadline are labelled and limited in number.', 'After a Threadline order together, the vouch becomes order-backed.', 'Makers cannot vouch for themselves.'].map((t) => (
              <View key={t} style={{ flexDirection: 'row', gap: 6 }}><Icon name="check" size={16} color="onSurfaceVariant" /><Text role="bodySmall" style={{ flex: 1 }}>{t}</Text></View>
            ))}
          </View>
        </>
      )}
      {error && step !== 5 ? <Notice tone="error" icon="error">{error}</Notice> : null}
    </Screen>
  );
}
