import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useQuery } from '@tanstack/react-query';
import { listMaterials } from '@/data/api/designer';
import { briefSchema, deleteDraft, runBudgetCheck, saveBriefDraft, saveBudgetCheck, type BriefInput } from '@/data/api/orders';
import { errorMessage, useAction } from '@/data/hooks';
import { CRAFTS, PRODUCT_TYPES } from '@/domain/catalog';
import { formatINR, rupees } from '@/domain/money';
import type { BriefAttachment, BudgetCheckResult } from '@/domain/types';
import { formatDate } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Badge, Button, Card, ChipGroup, ConfirmDialog, Icon, KeyValue, Notice, RadioRow, Screen, Stepper, Text, TextField, TopBar, useToast } from '@/ui';

const STEPS = ['What to make', 'Quantity and spec', 'Price and timing', 'Fabric', 'Tech pack', 'Who runs it', 'Review'] as const;
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const WEEKS = [3, 4, 6, 8, 12];

type Draft = Omit<BriefInput, 'targetPricePaise'> & { target: string; files: { uri: string; name: string; kind: BriefAttachment['kind'] }[] };

export function BriefBuilder({ initial, briefId, requestedMakerId }: { initial?: Partial<Draft>; briefId?: string; requestedMakerId?: string }) {
  const { colors } = useTheme();
  const toast = useToast();
  const [id, setId] = useState(briefId);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [check, setCheck] = useState<BudgetCheckResult | undefined>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [f, setF] = useState<Draft>({
    title: '', category: '', productType: '', description: '', quantity: 50, sizes: {}, spec: { colours: 1 }, target: '', deadline: undefined,
    deliverCity: '', productionCity: '', fabricSupply: 'designer', fabricPrefs: '', hasTechPack: false, runMode: 'self', files: [], ...initial,
  });
  const materials = useQuery({ queryKey: ['materials', ''], queryFn: () => listMaterials('') });
  const save = useAction((x: { d: Draft }) => saveBriefDraft(id, toInput(x.d), x.d.files, requestedMakerId));
  const budget = useAction(runBudgetCheck);
  const del = useAction(deleteDraft);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { setF((s) => ({ ...s, [k]: v })); setErrors({}); };

  // Autosave the draft (debounced) once it has a title, so nothing typed is lost.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!f.title.trim()) return;
    const t = setTimeout(() => save.mutate({ d: f }, { onSuccess: (newId) => setId(newId) }), 800);
    return () => clearTimeout(t);
  }, [f]); // eslint-disable-line react-hooks/exhaustive-deps

  const toInput = (d: Draft): Partial<BriefInput> => ({
    title: d.title, category: d.category, productType: d.productType, description: d.description, quantity: d.quantity, sizes: d.sizes, spec: d.spec,
    targetPricePaise: d.target ? rupees(Number(d.target)) : undefined, deadline: d.deadline, deliverCity: d.deliverCity, productionCity: d.productionCity,
    fabricSupply: d.fabricSupply, fabricPrefs: d.fabricPrefs, materialId: d.materialId, hasTechPack: d.hasTechPack, techPackName: d.techPackName, runMode: d.runMode,
  });

  const stepFields: Record<number, string[]> = { 0: ['title', 'category', 'productType'], 1: ['quantity'], 2: [], 3: ['fabricSupply'] };
  const validateStep = (s: number) => {
    const r = briefSchema.safeParse({ ...toInput(f), sizes: f.sizes ?? {}, spec: f.spec ?? {} });
    if (r.success) return true;
    const errs: Record<string, string> = {};
    for (const i of r.error.issues) { const k = String(i.path[0]); if (stepFields[s]?.includes(k) && !errs[k]) errs[k] = i.message; }
    if (s === 2 && f.target && (!Number(f.target) || Number(f.target) <= 0)) errs.target = 'Enter a price in rupees, e.g. 650.';
    if (s === 1) {
      const sum = Object.values(f.sizes ?? {}).reduce((a, b) => a + b, 0);
      if (sum > 0 && sum !== f.quantity) errs.sizes = `Sizes add up to ${sum}; the quantity is ${f.quantity}.`;
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };
  const next = () => {
    if (!validateStep(step)) return;
    if (step < STEPS.length - 1) setStep(step + 1);
  };
  const finish = () => {
    for (let s = 0; s < 4; s++) if (!validateStep(s)) { setStep(s); return; }
    if (!f.deadline) { setStep(2); setErrors({ deadline: 'Pick when you need it, so makers can say if the date works.' }); return; }
    save.mutate({ d: f }, {
      onSuccess: async (bid) => {
        setId(bid);
        if (check) await saveBudgetCheck(bid, check).catch(() => undefined);
        router.push({ pathname: '/shortlist/[id]', params: { id: bid } });
      },
      onError: (e) => toast.show(errorMessage(e), { kind: 'error' }),
    });
  };

  const pickImages = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 5, quality: 0.6 });
      if (r.canceled) return;
      const big = r.assets.find((a) => (a.fileSize ?? 0) > 10 * 1024 * 1024);
      if (big) return toast.show('Upload failed. Use images under 10 MB.', { kind: 'error' });
      set('files', [...f.files.filter((x) => x.kind === 'tech_pack'), ...f.files.filter((x) => x.kind !== 'tech_pack'), ...r.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? `reference-${i + 1}.jpg`, kind: 'reference' as const }))].slice(0, 6));
    } catch { toast.show('Could not open your photos. Check photo permissions in settings.', { kind: 'error' }); }
  };
  const pickTechPack = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*', 'application/zip'], copyToCacheDirectory: true });
      if (r.canceled) return;
      const a = r.assets[0];
      if ((a.size ?? 0) > 10 * 1024 * 1024) return toast.show('Upload failed. Use a PDF or image under 10 MB.', { kind: 'error' });
      setF((s) => ({ ...s, hasTechPack: true, techPackName: a.name, files: [...s.files.filter((x) => x.kind !== 'tech_pack'), { uri: a.uri, name: a.name, kind: 'tech_pack' }] }));
    } catch { toast.show('Could not open files on this device.', { kind: 'error' }); }
  };

  const doCheck = () => budget.mutate({ category: f.category, quantity: f.quantity, targetPricePaise: f.target ? rupees(Number(f.target)) : undefined, fabricSupply: f.fabricSupply, deadline: f.deadline, spec: f.spec }, { onSuccess: setCheck, onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) });

  const intro = (t: string, b?: string) => (<View style={{ gap: 4 }}><Text role="headlineSmall" accessibilityRole="header">{t}</Text>{b ? <Text role="bodyMedium" color="onSurfaceVariant">{b}</Text> : null}</View>);
  const refs = f.files.filter((x) => x.kind !== 'tech_pack');

  return (
    <Screen
      name="brief-builder"
      header={<TopBar title={f.title || 'New brief'} subtitle={`Step ${step + 1} of ${STEPS.length} · ${STEPS[step]}${save.isPending ? ' · saving…' : id ? ' · saved' : ''}`} onBack={step ? () => setStep(step - 1) : undefined}
        actions={id ? <Button label="Delete" variant="text" size="sm" onPress={() => setConfirmDelete(true)} /> : undefined} />}
      footer={step < STEPS.length - 1 ? <Button label="Continue" size="lg" onPress={next} /> : (
        <>
          <Button label="Find vouched makers" variant="spark" size="lg" commits loading={save.isPending} onPress={finish} />
          <Button label="Save draft" variant="text" fullWidth onPress={() => save.mutate({ d: f }, { onSuccess: (bid) => { setId(bid); toast.show('Brief saved to drafts'); router.back(); } })} />
        </>
      )}
    >
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }} style={{ flexDirection: 'row', gap: 4 }}>
        {STEPS.map((s, i) => <Pressable key={s} accessibilityLabel={`Go to ${s}`} onPress={() => i < step && setStep(i)} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.primary : colors.surfaceContainerHighest }} />)}
      </View>

      {step === 0 && (
        <>
          {intro('What do you want made?', 'Describe it once. Makers see exactly this.')}
          <TextField label="Name your brief" value={f.title} onChangeText={(t) => set('title', t)} error={errors.title} placeholder="e.g. Block-printed kurtas" />
          <Text role="labelLarge">Product</Text>
          <ChipGroup options={PRODUCT_TYPES} value={f.productType ? [f.productType] : []} onChange={(v) => set('productType', v[v.length - 1] ?? '')} multi={false} />
          {errors.productType ? <Text role="bodySmall" color="error">{errors.productType}</Text> : null}
          <Text role="labelLarge">Craft or service you need</Text>
          <ChipGroup options={CRAFTS} value={f.category ? [f.category] : []} onChange={(v) => set('category', v[v.length - 1] ?? '')} multi={false} />
          {errors.category ? <Text role="bodySmall" color="error">{errors.category}</Text> : null}
          <TextField label="Anything else makers should know" optional multiline value={f.description} onChangeText={(t) => set('description', t)} />
          <Text role="labelLarge">Reference photos or sketch</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {refs.map((r) => (
              <View key={r.uri} style={{ width: 84, height: 84, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceContainerHigh }}>
                <Image source={{ uri: r.uri }} style={{ width: '100%', height: '100%' }} accessibilityLabel={r.name} />
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${r.name}`} onPress={() => set('files', f.files.filter((x) => x.uri !== r.uri))} style={{ position: 'absolute', top: 2, right: 2, backgroundColor: 'rgba(12,29,61,0.7)', borderRadius: 12 }}>
                  <Icon name="close" size={20} tint="#FEF6EE" />
                </Pressable>
              </View>
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel="Add reference photos" onPress={pickImages} style={{ width: 84, height: 84, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.outline, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <Icon name="add_photo_alternate" color="onSurfaceVariant" />
              <Text role="labelSmall" color="onSurfaceVariant">Add</Text>
            </Pressable>
          </View>
          <Text role="bodySmall" color="onSurfaceVariant">Up to 5 images, under 10 MB each. Only makers you send the brief to can see them.</Text>
        </>
      )}

      {step === 1 && (
        <>
          {intro('Quantity and spec')}
          <Text role="labelLarge">Total pieces</Text>
          <Stepper label="Quantity" value={f.quantity} onChange={(n) => set('quantity', n)} step={10} min={1} max={100000} />
          {errors.quantity ? <Text role="bodySmall" color="error">{errors.quantity}</Text> : null}
          <Text role="labelLarge">Size split <Text role="bodySmall" color="onSurfaceVariant">Optional</Text></Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SIZES.map((s) => (
              <TextField key={s} label={s} mono keyboardType="number-pad" value={f.sizes?.[s] ? String(f.sizes[s]) : ''} containerStyle={{ width: 72 }}
                onChangeText={(t) => { const n = parseInt(t.replace(/\D/g, ''), 10); const sz = { ...(f.sizes ?? {}) }; if (n) sz[s] = n; else delete sz[s]; set('sizes', sz); }} />
            ))}
          </View>
          {errors.sizes ? <Text role="bodySmall" color="error">{errors.sizes}</Text> : null}
          <TextField label="Fabric" value={f.spec?.fabric ?? ''} onChangeText={(t) => set('spec', { ...f.spec, fabric: t })} helper="Fabric and weight help makers quote accurately." placeholder="e.g. Cotton mul, 60s" />
          <TextField label="Print, embroidery or finish" value={f.spec?.print ?? ''} onChangeText={(t) => set('spec', { ...f.spec, print: t })} placeholder="e.g. All-over buti, 2 colours" />
          <Text role="labelLarge">Number of colours</Text>
          <Stepper label="Colours" value={f.spec?.colours ?? 1} onChange={(n) => set('spec', { ...f.spec, colours: n })} min={0} max={12} />
        </>
      )}

      {step === 2 && (
        <>
          {intro('Price and timing', 'A target helps makers say early if it is not realistic.')}
          <TextField label="Target price per piece" optional prefix="₹" mono keyboardType="numeric" value={f.target} onChangeText={(t) => { set('target', t.replace(/[^\d.]/g, '')); setCheck(undefined); }} error={errors.target} />
          <Text role="labelLarge">Needed by</Text>
          <ChipGroup options={WEEKS.map((w) => ({ key: String(w), label: `${w} weeks` }))} multi={false}
            value={f.deadline ? [String(WEEKS.find((w) => Math.abs(new Date(f.deadline!).getTime() - (Date.now() + w * 7 * 86400000)) < 2 * 86400000) ?? '')] : []}
            onChange={(v) => { const w = Number(v[v.length - 1]); set('deadline', w ? new Date(Date.now() + w * 7 * 86400000).toISOString() : undefined); }} />
          {f.deadline ? <Text role="bodySmall" color="onSurfaceVariant">By {formatDate(f.deadline)}</Text> : null}
          {errors.deadline ? <Text role="bodySmall" color="error">{errors.deadline}</Text> : null}
          <TextField label="Deliver to (city)" value={f.deliverCity ?? ''} onChangeText={(t) => set('deliverCity', t)} leadingIcon="location_on" />
          <TextField label="Preferred production location" optional value={f.productionCity ?? ''} onChangeText={(t) => set('productionCity', t)} placeholder="Any, or e.g. Jaipur" />

          <Card tone="surfaceContainerLowest" outlined>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Icon name="bolt" color="tertiary" />
              <Text role="titleSmall" style={{ flex: 1 }}>Budget check</Text>
              <Badge label="Optional" tone="neutral" />
            </View>
            <Text role="bodySmall" color="onSurfaceVariant">Compares your target with real quotes and makers’ stated prices on Threadline. It never guesses a market price.</Text>
            {check ? (
              <View style={{ gap: 6 }}>
                <Badge label={{ realistic: 'Realistic', tight: 'Tight', unrealistic: 'Below the usual range', unavailable: 'Estimate unavailable' }[check.status]} icon={check.status === 'realistic' ? 'check_circle' : check.status === 'unavailable' ? 'info' : 'warning'} tone={check.status === 'realistic' ? 'success' : check.status === 'unrealistic' ? 'error' : 'neutral'} filledIcon />
                {check.lowPaise ? <KeyValue k="Typical range" v={`${formatINR(check.lowPaise)} to ${formatINR(check.highPaise!)}/pc`} mono /> : null}
                <Text role="bodySmall">{check.note}</Text>
                {check.suggestions.map((s) => <Text key={s} role="bodySmall">• {s}</Text>)}
                <Text role="labelSmall" color="outline">Based on {check.dataPoints} prices on Threadline (demo data).</Text>
              </View>
            ) : <Button label="Check my budget" variant="tonal" size="sm" loading={budget.isPending} disabled={!f.category} onPress={doCheck} />}
            {!f.category ? <Text role="bodySmall" color="onSurfaceVariant">Pick a craft on step 1 first.</Text> : null}
          </Card>
        </>
      )}

      {step === 3 && (
        <>
          {intro('Who supplies the fabric?', 'This changes what the quote includes, so prices compare like for like.')}
          <RadioRow label="I supply it" helper="The maker does job work only. You send fabric after booking." selected={f.fabricSupply === 'designer'} onPress={() => set('fabricSupply', 'designer')} icon="local_shipping" />
          <RadioRow label="Maker sources it to my spec" helper="The quote includes fabric at the spec you describe." selected={f.fabricSupply === 'maker_on_spec'} onPress={() => set('fabricSupply', 'maker_on_spec')} icon="storefront" />
          <RadioRow label="Help me source" helper="Pick from the material library and the maker buys it." selected={f.fabricSupply === 'help_source'} onPress={() => set('fabricSupply', 'help_source')} icon="texture" />
          {f.fabricSupply !== 'designer' ? <TextField label="Fabric preferences" optional multiline value={f.fabricPrefs ?? ''} onChangeText={(t) => set('fabricPrefs', t)} placeholder="e.g. Pre-washed, no polyester blends" /> : null}
          {f.fabricSupply === 'help_source' ? (
            <>
              <Text role="labelLarge">From the material library</Text>
              <ChipGroup options={(materials.data ?? []).map((m) => ({ key: m.material.id, label: m.material.name }))} value={f.materialId ? [f.materialId] : []} onChange={(v) => set('materialId', v[v.length - 1])} multi={false} />
            </>
          ) : null}
        </>
      )}

      {step === 4 && (
        <>
          {intro('Tech pack', 'No tech pack? The guided spec you filled in is enough to get quotes.')}
          {f.hasTechPack && f.techPackName ? (
            <Card tone="secondaryContainer">
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Icon name="description" color="onSecondaryContainer" />
                <Text role="titleSmall" color="onSecondaryContainer" style={{ flex: 1 }} numberOfLines={1}>{f.techPackName}</Text>
                <Button label="Remove" variant="text" size="sm" onPress={() => setF((s) => ({ ...s, hasTechPack: false, techPackName: undefined, files: s.files.filter((x) => x.kind !== 'tech_pack') }))} />
              </View>
            </Card>
          ) : <Button label="Upload a tech pack" variant="tonal" icon="upload_file" onPress={pickTechPack} />}
          <Text role="bodySmall" color="onSurfaceVariant">PDF, image or ZIP under 10 MB. Visible only to makers you send the brief to.</Text>
          <TextField label="Guided spec: measurements, trims, finishing" optional multiline value={f.spec?.notes ?? ''} onChangeText={(t) => set('spec', { ...f.spec, notes: t })} placeholder="e.g. Kurta length 44”, side slits 8”, wooden buttons, label at back neck." />
        </>
      )}

      {step === 5 && (
        <>
          {intro('Who runs it?')}
          <RadioRow label="I will" helper="You pick the maker, approve the sample and follow each stage. Standard fee." selected={f.runMode === 'self'} onPress={() => set('runMode', 'self')} icon="person" />
          <RadioRow label="Let Threadline manage this" helper="A production manager picks makers, checks the sample and runs delivery, for a managed fee shown up front." selected={f.runMode === 'managed'} onPress={() => set('runMode', 'managed')} icon="admin_panel_settings" />
          {f.runMode === 'managed' ? <Notice tone="info" title="Managed requests open with Threadline Ops">For now, send it as a standard brief. Managed orders, with a production manager, are switched on in the next build phase.</Notice> : null}
        </>
      )}

      {step === 6 && (
        <>
          {intro('Review your brief')}
          <Card tone="primary">
            <Text role="labelMedium" color="onPrimary">YOUR BRIEF</Text>
            <Text role="titleLarge" color="onPrimary">{f.title || 'Untitled'}</Text>
            <Text role="bodySmall" color="onPrimary">{[f.productType, f.category, f.spec?.fabric, f.spec?.colours ? `${f.spec.colours} colours` : null].filter(Boolean).join(' · ')}</Text>
          </Card>
          <Card>
            <KeyValue k="Quantity" v={`${f.quantity} pcs`} mono />
            {Object.keys(f.sizes ?? {}).length ? <KeyValue k="Sizes" v={Object.entries(f.sizes ?? {}).map(([k, v]) => `${k} ${v}`).join(' · ')} mono /> : null}
            <KeyValue k="Target" v={f.target ? `${formatINR(rupees(Number(f.target)))}/pc` : 'No target'} mono />
            <KeyValue k="Needed by" v={f.deadline ? formatDate(f.deadline) : 'Not set'} />
            <KeyValue k="Fabric" v={{ designer: 'You supply it', maker_on_spec: 'Maker sources to spec', help_source: 'Help me source' }[f.fabricSupply]} />
            <KeyValue k="Tech pack" v={f.hasTechPack ? 'Uploaded' : 'Guided spec'} />
            <KeyValue k="References" v={`${refs.length} ${refs.length === 1 ? 'image' : 'images'}`} />
          </Card>
          {check && check.status === 'unrealistic' ? <Notice tone="warning" icon="warning" title="Your target is below the usual range">{check.suggestions.join(' · ')}</Notice> : null}
          <Text role="bodySmall" color="onSurfaceVariant">Next you see 3 to 5 makers, ranked by who you know has worked with them. Nothing is sent until you choose.</Text>
        </>
      )}

      <ConfirmDialog visible={confirmDelete} title="Delete this draft?" body="The draft and its reference images are removed. This cannot be undone." confirmLabel="Delete draft" destructive onCancel={() => setConfirmDelete(false)}
        onConfirm={() => id && del.mutate(id, { onSuccess: () => { setConfirmDelete(false); toast.show('Draft deleted'); router.back(); }, onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) })} />
    </Screen>
  );
}
