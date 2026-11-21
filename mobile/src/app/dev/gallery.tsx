import React, { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, typeScale, type ColorRoles, type TypeRole } from '@/theme/tokens';
import { formatINR, rupees } from '@/domain/money';
import {
  Avatar, AvatarStack, Badge, BottomSheet, Button, Card, CheckRow, Chip, ChipGroup, ConfirmDialog, EmptyState, ErrorState, Icon, KeyValue,
  ListRow, Mascot, Mono, Notice, RadioRow, Screen, SearchBar, SectionHeader, Segmented, SkeletonCard, Stepper, Swatch, SwitchRow, Text, TextField,
  TopBar, TrustChip, useToast, type Pose,
} from '@/ui';

const ROLES: (keyof ColorRoles)[] = ['primary', 'primaryContainer', 'secondary', 'secondaryContainer', 'tertiary', 'tertiaryContainer', 'error', 'errorContainer', 'surface', 'surfaceContainerLow', 'surfaceContainer', 'surfaceContainerHigh', 'onSurface', 'onSurfaceVariant', 'outline', 'outlineVariant', 'inverseSurface'];
const POSES: { pose: Pose; job: string }[] = [
  { pose: 'main', job: 'Hello' }, { pose: 'cool', job: 'Done, and it went well' }, { pose: 'happy', job: 'Celebrate' }, { pose: 'swatches', job: 'Curating' },
  { pose: 'working', job: 'On it' }, { pose: 'shopping', job: 'Going sourcing' }, { pose: 'love', job: 'Saved and thanked' }, { pose: 'head', job: 'App icon head' },
];

/** Component gallery: every building block, bound to roles, so a token change shows everywhere. */
export default function Gallery() {
  const { colors, pref, setPref } = useTheme();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [chips, setChips] = useState<string[]>(['Block printing']);
  const [seg, setSeg] = useState<'brief' | 'quotes' | 'production'>('quotes');
  const [sw, setSw] = useState(true);
  const [radio, setRadio] = useState('designer');
  const [chk, setChk] = useState(false);
  const [qty, setQty] = useState(100);
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState(false);

  return (
    <Screen name="gallery" header={<TopBar title="Component gallery" />}>
      <Segmented value={pref} onChange={setPref} options={[{ key: 'system', label: 'System' }, { key: 'light', label: 'Light' }, { key: 'dark', label: 'Dark' }]} />

      <SectionHeader title="Colour roles" subtitle="Design with roles, never raw tones. 60 / 30 / 10." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {ROLES.map((r) => (
          <View key={r} style={{ width: '31%', gap: 4 }}>
            <View style={{ height: 40, borderRadius: radius.sm, backgroundColor: colors[r], borderWidth: 1, borderColor: colors.outlineVariant }} />
            <Text role="labelSmall" numberOfLines={1}>{r}</Text>
            <Mono size="monoSmall" color="onSurfaceVariant">{colors[r]}</Mono>
          </View>
        ))}
      </View>

      <SectionHeader title="Type scale" subtitle="Young Serif for voice, DM Sans for everything you read and tap, Roboto Mono for numbers." />
      {(Object.keys(typeScale) as TypeRole[]).filter((r) => !r.startsWith('display')).map((r) => (
        <Text key={r} role={r} numberOfLines={1}>{r.startsWith('mono') ? `${formatINR(rupees(120000))} · MOQ 050 m` : `${r} · Find the right hands`}</Text>
      ))}

      <SectionHeader title="Buttons" subtitle="One primary per view. Small buttons never commit." />
      <Button label="Pay deposit ₹4,200" variant="filled" size="lg" commits icon="payments" onPress={() => toast.show('Filled, large: sends, pays, approves')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button label="Approve sample" variant="spark" commits onPress={() => toast.show('Marigold: the one key action')} />
        <Button label="Ask a question" variant="tonal" icon="chat" onPress={() => undefined} />
        <Button label="Save brief" variant="outlined" onPress={() => undefined} />
        <Button label="Skip for now" variant="text" onPress={() => undefined} />
        <Button label="Cancel order" variant="danger" onPress={() => setDialog(true)} />
        <Button label="Filter" variant="outlined" size="sm" icon="tune" onPress={() => undefined} />
        <Button label="Loading" variant="tonal" loading onPress={() => undefined} />
        <Button label="Disabled" variant="tonal" disabled onPress={() => undefined} />
      </View>

      <SectionHeader title="Controls" />
      <SearchBar value={q} onChangeText={setQ} placeholder="Search makers, fabrics, cities" />
      <SearchBar value="" onChangeText={() => undefined} placeholder="Search makers" offline />
      <ChipGroup options={['Block printing', 'Dyeing', 'Weaving', 'Under ₹500', 'Jaipur']} value={chips} onChange={setChips} />
      <Segmented value={seg} onChange={setSeg} options={[{ key: 'brief', label: 'Brief' }, { key: 'quotes', label: 'Quotes' }, { key: 'production', label: 'Production' }]} />
      <TextField label="Fabric" placeholder="e.g. Handloom cotton, 120 GSM" helper="Fabric and weight help makers quote accurately" />
      <TextField label="Tech pack" value="tech-pack-v3.zip" error="Upload a PDF or image under 10 MB" onChangeText={() => undefined} />
      <TextField label="Target price" prefix="₹" suffix="/ pc" mono keyboardType="numeric" defaultValue="650" />
      <SwitchRow label="Notify me when a maker quotes" helper="Push and email" value={sw} onValueChange={setSw} />
      <RadioRow label="Designer" helper="I want things made" icon="checkroom" selected={radio === 'designer'} onPress={() => setRadio('designer')} />
      <RadioRow label="Maker" helper="I make things" icon="factory" selected={radio === 'maker'} onPress={() => setRadio('maker')} />
      <CheckRow label="Count: 100 pieces, as the dispatch photo shows" checked={chk} onPress={() => setChk(!chk)} />
      <Stepper label="Quantity" value={qty} onChange={setQty} step={10} min={10} />

      <SectionHeader title="Badges and trust" subtitle="Glyph + word + colour. Outside-Threadline vouches are always labelled." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Badge label="Verified" icon="verified" tone="primary" filledIcon />
        <Badge label="Quoted" icon="request_quote" tone="secondary" />
        <Badge label="Shortlisted" icon="bookmark" tone="neutral" />
        <Badge label="New" icon="bolt" tone="spark" />
        <Badge label="Problem" icon="error" tone="error" filledIcon />
      </View>
      <View style={{ gap: 6 }}>
        {(['network', 'friends', 'verified', 'new', 'pending', 'order_backed', 'outside', 'unclaimed', 'sponsored'] as const).map((k) => <TrustChip key={k} kind={k} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Avatar name="Naina Kulkarni" /><Avatar name="Imran Prints" tone="secondary" /><Avatar name="Meher" tone="spark" />
        <AvatarStack names={['Jaipur Block', 'Kutch Bandhani', 'Surat Digital', 'Bagru', 'Sanganer']} label="5 makers quoting" />
      </View>

      <SectionHeader title="Cards and rows" />
      <Card>
        <Swatch tone="#2B3F7A" seed="imran" label="Indigo dabu on mul" height={140} />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Text role="titleMedium" numberOfLines={1} style={{ flex: 1 }}>Surat Digital Prints and Textiles</Text>
          <Mono size="monoLarge">₹210/m</Mono>
        </View>
        <Text role="bodySmall" color="onSurfaceVariant">Digital print · Surat · MOQ 150 m</Text>
        <TrustChip kind="verified" compact />
      </Card>
      <Card tone="primary">
        <Text role="labelMedium" style={{ color: colors.onPrimary }}>YOUR BRIEF · TL-0421</Text>
        <Text role="titleLarge" style={{ color: colors.onPrimary }}>Block-printed kurta set, 120 pcs</Text>
        <Text role="bodySmall" style={{ color: colors.onPrimary }}>Cotton mul · 2 colours · Target ₹650 / pc</Text>
      </Card>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['buti', 'stripe', 'check', 'dots'] as const).map((m, i) => <Swatch key={m} motif={m} tone={['#B0413E', '#2F6B5A', '#D9A441', '#C0392B'][i]} height={72} style={{ flex: 1 }} />)}
      </View>
      <Card>
        <KeyValue k="Imran Prints receives, in full" v={formatINR(rupees(20160))} mono strong />
        <KeyValue k="Threadline platform fee" helper="Paid by you, never taken from the maker" v={formatINR(0)} mono />
      </Card>
      <ListRow icon="local_shipping" title="Dispatched" subtitle="Delhivery DLV2026098" meta="2 h ago" onPress={() => undefined} />

      <SectionHeader title="Feedback" />
      <Notice tone="info" title="Fewer than 3 quotes in 24 hours">We widened the search to 2 more makers. Nothing changes on your side.</Notice>
      <Notice tone="success" icon="check_circle" title="Sample approved">₹6,048 released to Imran Prints.</Notice>
      <Notice tone="warning" icon="schedule" title="Running 2 days late">Imran posted a new date: 6 Dec, was 4 Dec.</Notice>
      <Notice tone="test" title="Test mode">No real money moves.</Notice>
      <ErrorState onRetry={() => toast.show('Retried')} />
      <ErrorState offline />
      <SkeletonCard />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button label="Show toast" variant="tonal" size="sm" onPress={() => toast.show('Brief saved to drafts', { action: { label: 'Undo', onPress: () => toast.show('Undone', { kind: 'info' }) } })} />
        <Button label="Error toast" variant="tonal" size="sm" onPress={() => toast.show('Upload failed. Use a file under 10 MB.', { kind: 'error' })} />
        <Button label="Bottom sheet" variant="tonal" size="sm" onPress={() => setSheet(true)} />
      </View>

      <SectionHeader title="The peacock" subtitle="Pick the pose by what just happened. Empty, waiting and success only. Never on money screens." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' }}>
        {POSES.map((p) => (
          <View key={p.pose} style={{ width: '46%', alignItems: 'center', gap: 6, padding: 8, borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow }}>
            <Mascot pose={p.pose} height={p.pose === 'head' ? 72 : 110} />
            <Text role="labelMedium">{p.pose} · {p.job}</Text>
          </View>
        ))}
      </View>
      <EmptyState title="Nothing shortlisted yet" body="Tap the bookmark on any maker card and they will wait for you here, with their quotes side by side." action="Find makers" onAction={() => undefined} />

      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Icon name="home" /><Icon name="search" /><Icon name="checkroom" /><Icon name="content_cut" /><Icon name="factory" /><Icon name="verified" filled color="primary" /><Icon name="local_shipping" /><Icon name="request_quote" /><Icon name="payments" />
      </View>

      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Filters" footer={<Button label="Show 12 makers" size="lg" onPress={() => setSheet(false)} />}>
        <Text role="titleSmall">Craft</Text>
        <ChipGroup options={['Block printing', 'Dyeing', 'Weaving']} value={chips} onChange={setChips} />
      </BottomSheet>
      <ConfirmDialog visible={dialog} title="Cancel this order?" body="What you get back depends on how far the work has gone. You see the amount before you confirm." confirmLabel="Cancel order" destructive onCancel={() => setDialog(false)} onConfirm={() => { setDialog(false); toast.show('Example only'); }} />
    </Screen>
  );
}
