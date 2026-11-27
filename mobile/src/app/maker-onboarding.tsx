import React, { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addPortfolio, claimablePages, claimPage, getMakerSelf, removePortfolio, saveMakerProfile, setPayoutAccount, uploadDocument, type MakerProfileInput } from '@/data/api/maker';
import { errorMessage, useAction } from '@/data/hooks';
import { BUSINESS_TYPES, CRAFTS, PRODUCT_TYPES } from '@/domain/catalog';
import { rupees } from '@/domain/money';
import { pickDocument, pickPhotos } from '@/features/maker/useUpload';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Badge, Button, Card, ChipGroup, Icon, Mascot, Notice, RadioRow, Screen, Segmented, Text, TextField, TopBar, useToast } from '@/ui';

const STEPS = ['Your business', 'What you do', 'Where you are', 'How you take orders', 'Photos', 'Where we pay you', 'Verification'] as const;
const LANGS = ['Hindi', 'English', 'Gujarati', 'Marathi', 'Tamil', 'Bengali', 'Urdu'];

/** Maker onboarding (IA flow 17): about ten minutes; save and finish later; the field team can help. */
export default function MakerOnboarding() {
  const { colors } = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const self = useQuery({ queryKey: ['maker-self'], queryFn: getMakerSelf });
  const claims = useQuery({ queryKey: ['claimable'], queryFn: claimablePages });
  const save = useAction(({ p, c, finish }: { p: Partial<MakerProfileInput>; c?: Parameters<typeof saveMakerProfile>[1]; finish: boolean }) => saveMakerProfile(p, c, finish));
  const claim = useAction(claimPage);
  const photo = useAction(addPortfolio);
  const unphoto = useAction(removePortfolio);
  const payout = useAction((v: Parameters<typeof setPayoutAccount>[0]) => setPayoutAccount(v));
  const doc = useAction(uploadDocument);

  const [step, setStep] = useState(0);
  const [error, setError] = useState<string>();
  const [f, setF] = useState({
    businessName: '', ownerName: '', businessType: 'unit' as MakerProfileInput['businessType'], crafts: [] as string[], services: [] as string[], city: '', area: '', about: '',
    phone: '', whatsapp: '', moq: '', leadTimeDays: '', priceMin: '', priceMax: '', priceUnit: 'pc' as 'pc' | 'm', capacity: '', fabricSourcing: 'none' as MakerProfileInput['fabricSourcing'], languages: [] as string[],
  });
  const [pay, setPay] = useState({ method: 'upi' as 'upi' | 'bank', upiId: '', accountNumber: '', ifsc: '', name: '' });
  const [caption, setCaption] = useState('');

  useEffect(() => {
    const m = self.data?.maker;
    if (!m) return;
    setF((s) => ({
      ...s, businessName: s.businessName || m.businessName, ownerName: s.ownerName || m.ownerName || self.data!.user.fullName, businessType: m.businessType,
      crafts: s.crafts.length ? s.crafts : m.crafts, services: s.services.length ? s.services : m.services, city: s.city || m.city, area: s.area || m.area || '', about: s.about || m.about || '',
      moq: s.moq || (m.moq ? String(m.moq) : ''), leadTimeDays: s.leadTimeDays || (m.leadTimeDays ? String(m.leadTimeDays) : ''), priceMin: s.priceMin || (m.priceMinPaise ? String(m.priceMinPaise / 100) : ''),
      priceMax: s.priceMax || (m.priceMaxPaise ? String(m.priceMaxPaise / 100) : ''), capacity: s.capacity || (m.monthlyCapacityPcs ? String(m.monthlyCapacityPcs) : ''), fabricSourcing: m.fabricSourcing, languages: s.languages.length ? s.languages : m.languages,
      phone: s.phone || (self.data!.contact?.phone ?? self.data!.user.phone).replace('+91', ''),
    }));
    setPay((p) => ({ ...p, name: p.name || m.ownerName || self.data!.user.fullName }));
  }, [self.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((s) => ({ ...s, [k]: v })); setError(undefined); };
  const num = (s: string) => (s.trim() ? Number(s.replace(/[^\d.]/g, '')) : undefined);
  const profile = (): Partial<MakerProfileInput> => ({
    businessName: f.businessName, ownerName: f.ownerName, businessType: f.businessType, crafts: f.crafts, services: f.services, city: f.city, area: f.area || undefined, about: f.about || undefined,
    moq: num(f.moq), leadTimeDays: num(f.leadTimeDays), priceMinPaise: num(f.priceMin) ? rupees(num(f.priceMin)!) : undefined, priceMaxPaise: num(f.priceMax) ? rupees(num(f.priceMax)!) : undefined,
    priceUnit: f.priceUnit, monthlyCapacityPcs: num(f.capacity), fabricSourcing: f.fabricSourcing, languages: f.languages,
  });
  const checks: Record<number, () => string | undefined> = {
    0: () => (f.businessName.trim().length < 2 ? 'Enter your business or unit name.' : f.ownerName.trim().length < 2 ? 'Enter your name.' : undefined),
    1: () => (!f.crafts.length ? 'Pick at least one craft or service.' : undefined),
    2: () => (f.city.trim().length < 2 ? 'Enter your city.' : undefined),
    3: () => (!num(f.moq) ? 'Enter your minimum order.' : !num(f.leadTimeDays) ? 'Enter how many days you usually need.' : !num(f.priceMin) || !num(f.priceMax) ? 'Enter your usual price range.' : num(f.priceMax)! < num(f.priceMin)! ? 'Highest price must be at least the lowest.' : !num(f.capacity) ? 'Enter how many pieces you can take on in a month.' : undefined),
  };
  const next = () => {
    const e = checks[step]?.();
    if (e) return setError(e);
    save.mutate({ p: profile(), c: step === 2 ? { phone: f.phone, whatsapp: f.whatsapp || f.phone } : undefined, finish: false }, {
      onSuccess: () => setStep((s) => Math.min(STEPS.length - 1, s + 1)),
      onError: (er) => setError(errorMessage(er)),
    });
  };
  const publish = () => save.mutate({ p: profile(), finish: true }, {
    onSuccess: async () => { await qc.invalidateQueries(); toast.show('Your page is live with a New label. You can start quoting.'); router.replace('/(maker)/home'); },
    onError: (e) => setError(errorMessage(e)),
  });

  const addPhotos = async () => {
    try {
      const picked = await pickPhotos(5);
      for (const p of picked) await photo.mutateAsync({ uri: p.uri, caption: caption.trim() || p.name.replace(/\.\w+$/, '') });
      if (picked.length) { setCaption(''); toast.show(`${picked.length} ${picked.length === 1 ? 'photo' : 'photos'} added`); }
    } catch (e) { toast.show(errorMessage(e) || 'Could not open your photos.', { kind: 'error' }); }
  };
  const addDoc = async (docType: 'id' | 'business_proof' | 'gst') => {
    try {
      const d = await pickDocument();
      if (d) await doc.mutateAsync({ docType, uri: d.uri, fileName: d.name, size: d.size });
      if (d) toast.show('Uploaded. Only you and the Threadline team can open it.');
    } catch (e) { toast.show(errorMessage(e), { kind: 'error' }); }
  };
  const savePayout = () => {
    const v = pay.method === 'upi' ? { method: 'upi' as const, upiId: pay.upiId, nameOnAccount: pay.name } : { method: 'bank' as const, accountNumber: pay.accountNumber, ifsc: pay.ifsc, nameOnAccount: pay.name };
    payout.mutate(v, { onSuccess: (r) => { toast.show(r.nameMatch ? 'Payout account saved' : 'Saved. The name does not match your profile, so our team will check it.'); setStep(6); }, onError: (e) => setError(errorMessage(e)) });
  };

  const s = self.data;
  const photos = s?.portfolio ?? [];
  const hasDoc = (t: string) => s?.documents.find((x) => x.docType === t);
  const intro = (t: string, b?: string) => (<View style={{ gap: 4 }}><Text role="headlineSmall" accessibilityRole="header">{t}</Text>{b ? <Text role="bodyMedium" color="onSurfaceVariant">{b}</Text> : null}</View>);

  if (claims.data?.length && step === 0 && s?.maker.verificationStatus !== 'new') {
    const c = claims.data[0];
    return (
      <Screen name="maker-claim" header={<TopBar title="Claim your page" back={false} />} footer={<>
        <Button label={`Claim ${c.maker.businessName}`} size="lg" commits loading={claim.isPending} onPress={() => claim.mutate(c.maker.id, { onSuccess: async () => { await qc.invalidateQueries(); toast.show('Page claimed. Check the details and make it yours.'); }, onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) })} />
        <Button label="This is not my business" variant="text" fullWidth onPress={() => qc.setQueryData(['claimable'], [])} />
      </>}>
        <View style={{ alignItems: 'center' }}><Mascot pose="happy" height={110} /></View>
        {intro(`A designer already started a page for ${c.maker.businessName}`, 'Part of it is filled in. Claim it, check the details and add your photos.')}
        {c.vouches.map((v) => (
          <Card key={v.line} tone="secondaryContainer">
            <Text role="bodyMedium" color="onSecondaryContainer">“{v.line}”</Text>
            <Text role="bodySmall" color="onSecondaryContainer">{v.by.name}{v.by.detail ? `, ${v.by.detail}` : ''} · worked together outside Threadline</Text>
          </Card>
        ))}
      </Screen>
    );
  }

  return (
    <Screen
      name="maker-onboarding"
      header={<TopBar title="Set up your page" subtitle={`Step ${step + 1} of ${STEPS.length} · ${STEPS[step]}`} back={step > 0} onBack={() => setStep(step - 1)} />}
      footer={<>{error ? <Notice tone="error" icon="error">{error}</Notice> : null}{step === STEPS.length - 1 ? (
        <>
          <Button label="Publish my page" variant="spark" size="lg" commits loading={save.isPending} onPress={publish} />
          <Text role="bodySmall" color="onSurfaceVariant" align="center">You go live with a New label and can quote straight away.</Text>
        </>
      ) : step === 5 ? (
        <Button label="Save payout account" size="lg" commits loading={payout.isPending} onPress={savePayout} />
      ) : step === 4 ? (
        <Button label="Continue" size="lg" disabled={photos.length < 3} onPress={() => setStep(5)} />
      ) : (
        <>
          <Button label="Continue" size="lg" loading={save.isPending} onPress={next} />
          {step > 0 ? <Button label="Save and finish later" variant="text" fullWidth onPress={() => save.mutate({ p: profile(), finish: false }, { onSuccess: () => toast.show('Saved. Pick up where you left off any time.') })} /> : null}
        </>
      )}</>}
    >
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }} style={{ flexDirection: 'row', gap: 4 }}>
        {STEPS.map((x, i) => <View key={x} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.secondary : colors.surfaceContainerHighest }} />)}
      </View>

      {step === 0 && (
        <>
          <View style={{ alignItems: 'center' }}><Mascot pose="main" height={110} /></View>
          {intro('Set up your page', 'About ten minutes. Save and finish later, or ask our field team to do it with you.')}
          <TextField label="Business or unit name" value={f.businessName} onChangeText={(t) => set('businessName', t)} placeholder="e.g. Imran Prints" />
          <TextField label="Your name" value={f.ownerName} onChangeText={(t) => set('ownerName', t)} autoComplete="name" />
          <Text role="labelLarge">What kind of work do you do?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {BUSINESS_TYPES.map((b) => {
              const on = f.businessType === b.key;
              return (
                <Pressable key={b.key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => set('businessType', b.key)}
                  style={{ width: '31%', alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? colors.secondary : colors.outlineVariant, backgroundColor: on ? colors.secondaryContainer : colors.surfaceContainerLowest }}>
                  <Icon name={b.icon as never} size={28} color={on ? 'onSecondaryContainer' : 'onSurfaceVariant'} />
                  <Text role="labelMedium" color={on ? 'onSecondaryContainer' : 'onSurface'} align="center">{b.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {step === 1 && (
        <>
          {intro('What do you do?', 'These decide which briefs reach you.')}
          <Text role="labelLarge">Crafts and services</Text>
          <ChipGroup options={CRAFTS} value={f.crafts} onChange={(v) => set('crafts', v)} />
          <Text role="labelLarge">What you make <Text role="bodySmall" color="onSurfaceVariant">Optional</Text></Text>
          <ChipGroup options={PRODUCT_TYPES} value={f.services} onChange={(v) => set('services', v)} />
          <TextField label="About your work" optional multiline value={f.about} onChangeText={(t) => set('about', t)} helper="Write in Hindi or English. Designers see it in their language once translation is on." placeholder="e.g. Third-generation block printers. Small batches welcome." />
          <Text role="labelLarge">Languages you speak</Text>
          <ChipGroup options={LANGS} value={f.languages} onChange={(v) => set('languages', v)} />
        </>
      )}

      {step === 2 && (
        <>
          {intro('Where you are')}
          <TextField label="City" value={f.city} onChangeText={(t) => set('city', t)} leadingIcon="location_on" />
          <TextField label="Area" optional value={f.area} onChangeText={(t) => set('area', t)} placeholder="e.g. Sanganer" />
          <TextField label="Mobile number" prefix="+91" mono keyboardType="phone-pad" value={f.phone} onChangeText={(t) => set('phone', t)} helper="Hidden from designers until they book you." />
          <TextField label="WhatsApp number" optional prefix="+91" mono keyboardType="phone-pad" value={f.whatsapp} onChangeText={(t) => set('whatsapp', t)} placeholder="Same as mobile" />
        </>
      )}

      {step === 3 && (
        <>
          {intro('How you take orders', 'You will not get requests below your minimum or beyond your capacity.')}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextField label="Minimum order" mono keyboardType="number-pad" value={f.moq} onChangeText={(t) => set('moq', t)} suffix="pcs" containerStyle={{ flex: 1 }} />
            <TextField label="Usual lead time" mono keyboardType="number-pad" value={f.leadTimeDays} onChangeText={(t) => set('leadTimeDays', t)} suffix="days" containerStyle={{ flex: 1 }} />
          </View>
          <Segmented value={f.priceUnit} onChange={(v) => set('priceUnit', v)} options={[{ key: 'pc', label: 'Price per piece' }, { key: 'm', label: 'Price per metre' }]} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextField label="Lowest" prefix="₹" mono keyboardType="numeric" value={f.priceMin} onChangeText={(t) => set('priceMin', t)} containerStyle={{ flex: 1 }} />
            <TextField label="Highest" prefix="₹" mono keyboardType="numeric" value={f.priceMax} onChangeText={(t) => set('priceMax', t)} containerStyle={{ flex: 1 }} />
          </View>
          <TextField label="Pieces you can take on in a month" mono keyboardType="number-pad" value={f.capacity} onChangeText={(t) => set('capacity', t)} suffix="pcs" />
          <Text role="labelLarge">Fabric</Text>
          <RadioRow label="Designer supplies it (job work)" selected={f.fabricSourcing === 'none'} onPress={() => set('fabricSourcing', 'none')} />
          <RadioRow label="I can source it to their spec" selected={f.fabricSourcing === 'on_spec'} onPress={() => set('fabricSourcing', 'on_spec')} />
          <RadioRow label="I source fabric regularly" selected={f.fabricSourcing === 'full'} onPress={() => set('fabricSourcing', 'full')} />
        </>
      )}

      {step === 4 && (
        <>
          {intro('Photos of your work', 'At least 3 real photos of your own work. No stock pictures, and no designer’s design without asking them.')}
          <TextField label="Caption for the next photos" optional value={caption} onChangeText={setCaption} placeholder="e.g. Indigo dabu on mul" />
          <Button label="Add photos" variant="tonal" icon="add_photo_alternate" loading={photo.isPending} onPress={addPhotos} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {photos.map((p) => (
              <View key={p.id} style={{ width: 96, gap: 2 }}>
                {p.mediaUri ? <Image source={{ uri: p.mediaUri }} style={{ width: 96, height: 96, borderRadius: radius.md }} accessibilityLabel={p.caption} /> : <View style={{ width: 96, height: 96, borderRadius: radius.md, backgroundColor: p.tone ?? colors.surfaceContainerHigh }} />}
                <Text role="labelSmall" numberOfLines={1}>{p.caption}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${p.caption}`} onPress={() => unphoto.mutate(p.id)}><Text role="labelSmall" color="error">Remove</Text></Pressable>
              </View>
            ))}
          </View>
          <Badge label={`${photos.length} of 3 needed`} icon={photos.length >= 3 ? 'check' : 'photo_camera'} tone={photos.length >= 3 ? 'success' : 'neutral'} />
        </>
      )}

      {step === 5 && (
        <>
          {intro('Where we pay you', 'Listing is free. You receive your full quote; the designer pays Threadline’s fee.')}
          <Segmented value={pay.method} onChange={(v) => setPay({ ...pay, method: v })} options={[{ key: 'upi', label: 'UPI' }, { key: 'bank', label: 'Bank account' }]} />
          {pay.method === 'upi' ? (
            <TextField label="UPI ID" autoCapitalize="none" value={pay.upiId} onChangeText={(t) => { setPay({ ...pay, upiId: t }); setError(undefined); }} placeholder="name@okbank" />
          ) : (
            <>
              <TextField label="Account number" mono keyboardType="number-pad" value={pay.accountNumber} onChangeText={(t) => { setPay({ ...pay, accountNumber: t }); setError(undefined); }} helper="Only the last 4 digits are shown in the app." />
              <TextField label="IFSC" mono autoCapitalize="characters" value={pay.ifsc} onChangeText={(t) => { setPay({ ...pay, ifsc: t.toUpperCase() }); setError(undefined); }} />
            </>
          )}
          <TextField label="Name on the account" value={pay.name} onChangeText={(t) => { setPay({ ...pay, name: t }); setError(undefined); }} helper="Payouts go only to an account in your verified name." />
          {s?.payout ? <Notice tone="success" icon="check_circle">{`Saved: ${s.payout.upiId ?? `Bank ••${s.payout.accountLast4}`}. Continue, or enter a new one to replace it.`}</Notice> : null}
          {s?.payout ? <Button label="Keep this account and continue" variant="text" fullWidth onPress={() => setStep(6)} /> : null}
        </>
      )}

      {step === 6 && (
        <>
          {intro('Verification', 'Optional now, needed for the Verified badge. Documents are private: only you and the Threadline team can open them.')}
          {([['id', 'ID proof', 'Aadhaar (masked), PAN or voter ID'], ['business_proof', 'Business proof', 'Udyam certificate, shop licence or GST'], ['gst', 'GST certificate', 'Only if you are registered']] as const).map(([k, l, h]) => {
            const d = hasDoc(k);
            return (
              <Card key={k}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Icon name={d ? 'check_circle' : 'upload_file'} color={d ? 'secondary' : 'onSurfaceVariant'} filled={!!d} />
                  <View style={{ flex: 1 }}>
                    <Text role="titleSmall">{l}</Text>
                    <Text role="bodySmall" color="onSurfaceVariant">{d ? `${d.fileName} · ${d.status === 'accepted' ? 'checked' : 'waiting for our team'}` : h}</Text>
                  </View>
                  <Button label={d ? 'Replace' : 'Upload'} variant="outlined" size="sm" onPress={() => addDoc(k)} />
                </View>
              </Card>
            );
          })}
          <View style={{ gap: 6, padding: 12, borderRadius: radius.md, backgroundColor: colors.surfaceContainerHigh }}>
            <Text role="titleSmall">What happens next</Text>
            {['Your page goes live with a New label, and you can start quoting straight away.', 'We check your ID and business proof, and visit or video-call your unit.', 'After your first orders go well, the label changes to Verified and you rank higher.'].map((t) => (
              <View key={t} style={{ flexDirection: 'row', gap: 6 }}><Icon name="check" size={16} color="onSurfaceVariant" /><Text role="bodySmall" style={{ flex: 1 }}>{t}</Text></View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}
