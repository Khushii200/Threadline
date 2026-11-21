import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import Svg, { Circle as SvgCircle, Rect, Text as SvgText } from 'react-native-svg';
import { craftClusters, listMaterials, searchMakers, toggleFollow, toggleLike, toggleSave, workFeed, type MakerSearch } from '@/data/api/designer';
import { errorMessage, useAction } from '@/data/hooks';
import { CITIES, CRAFTS } from '@/domain/catalog';
import { rupees } from '@/domain/money';
import { MakerCard, MaterialCard, PostCard } from '@/features/designer/cards';
import { AppHeader } from '@/features/shell/AppHeader';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { BottomSheet, Button, Chip, ChipGroup, EmptyState, ErrorState, Notice, RadioRow, Screen, SearchBar, Segmented, SkeletonCard, Text, useToast } from '@/ui';

type Tab = 'makers' | 'work' | 'materials' | 'map';

export default function Discover() {
  const [tab, setTab] = useState<Tab>('makers');
  return (
    <Screen name="discover" header={<AppHeader title="Discover" />}>
      <Segmented value={tab} onChange={setTab} options={[{ key: 'makers', label: 'Makers' }, { key: 'work', label: 'Work' }, { key: 'materials', label: 'Materials' }, { key: 'map', label: 'Map' }]} />
      {tab === 'makers' && <Makers />}
      {tab === 'work' && <Work />}
      {tab === 'materials' && <Materials />}
      {tab === 'map' && <MapView />}
    </Screen>
  );
}

const DEFAULT: MakerSearch = { q: '', crafts: [], cities: [], fabric: 'any', trust: 'all', sort: 'trust' };

function Makers() {
  const toast = useToast();
  const [f, setF] = useState<MakerSearch>(DEFAULT);
  const [draft, setDraft] = useState<MakerSearch>(DEFAULT);
  const [sheet, setSheet] = useState<'filters' | 'sort' | null>(null);
  const q = useQuery({ queryKey: ['makers', f], queryFn: () => searchMakers(f) });
  const save = useAction(({ id }: { id: string; name: string }) => toggleSave('maker', id));
  const activeFilters = (f.crafts?.length ?? 0) + (f.cities?.length ?? 0) + (f.maxMoq ? 1 : 0) + (f.maxPricePaise ? 1 : 0) + (f.maxLeadDays ? 1 : 0) + (f.fabric !== 'any' ? 1 : 0);
  const sortLabel = { trust: 'People you know first', price: 'Lowest price', lead: 'Fastest', moq: 'Smallest minimum' }[f.sort ?? 'trust'];

  return (
    <>
      <SearchBar value={f.q ?? ''} onChangeText={(t) => setF({ ...f, q: t })} placeholder="Search makers, crafts, cities" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="Vouched by my network" selected={f.trust === 'network'} onPress={() => setF({ ...f, trust: f.trust === 'network' ? 'all' : 'network' })} />
        <Chip label="Verified" selected={f.trust === 'verified'} onPress={() => setF({ ...f, trust: f.trust === 'verified' ? 'all' : 'verified' })} />
        <Chip label={activeFilters ? `Filters · ${activeFilters}` : 'Filters'} icon="tune" selected={activeFilters > 0} onPress={() => { setDraft(f); setSheet('filters'); }} />
        <Chip label={sortLabel} icon="sort" onPress={() => setSheet('sort')} />
      </View>

      {q.isLoading ? (<><SkeletonCard /><SkeletonCard /><SkeletonCard /></>) : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <>
          {f.trust === 'network' && q.data!.networkEmpty ? (
            <EmptyState pose="shopping" title="No one you know has vouched for a maker like this yet" body="Turn off “Vouched by my network” to see Verified makers, or ask your circle who they use." action="Show Verified makers" onAction={() => setF({ ...f, trust: 'verified' })} secondary="Ask your circle" onSecondary={() => router.push('/(designer)/circles')} />
          ) : null}
          {f.trust === 'all' && q.data!.networkEmpty && q.data!.results.length ? (
            <Notice tone="info" icon="groups" title="No one you know has used these makers yet">Ranked by Verified status and Threadline orders instead. Join a circle or vouch for makers you use to change that.</Notice>
          ) : null}
          <Text role="bodySmall" color="onSurfaceVariant">{q.data!.results.length} {q.data!.results.length === 1 ? 'maker' : 'makers'}</Text>
          {q.data!.results.map((vm) => (
            <MakerCard key={vm.maker.id} vm={vm} onToggleSave={() => save.mutate({ id: vm.maker.id, name: vm.maker.businessName }, {
              onSuccess: (on) => toast.show(on ? `${vm.maker.businessName} saved to My Book` : `Removed from My Book`, on ? { action: { label: 'Open', onPress: () => router.push('/(designer)/book') } } : undefined),
              onError: (e) => toast.show(errorMessage(e), { kind: 'error' }),
            })} />
          ))}
          {!q.data!.results.length && !(f.trust === 'network' && q.data!.networkEmpty) ? (
            <EmptyState pose="shopping" title="No makers match" body="Try fewer filters or a broader search. Your filters narrowed this list, not the makers on Threadline." action="Clear filters" onAction={() => setF(DEFAULT)} />
          ) : null}
        </>
      )}

      <BottomSheet visible={sheet === 'filters'} onClose={() => setSheet(null)} title="Filters" footer={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Clear" variant="text" onPress={() => setDraft({ ...DEFAULT, q: f.q, trust: f.trust, sort: f.sort })} />
          <View style={{ flex: 1 }}><Button label="Show makers" fullWidth onPress={() => { setF(draft); setSheet(null); }} /></View>
        </View>
      }>
        <Text role="titleSmall">Craft or service</Text>
        <ChipGroup options={CRAFTS} value={draft.crafts ?? []} onChange={(v) => setDraft({ ...draft, crafts: v })} />
        <Text role="titleSmall">City</Text>
        <ChipGroup options={CITIES} value={draft.cities ?? []} onChange={(v) => setDraft({ ...draft, cities: v })} />
        <Text role="titleSmall">Minimum order up to</Text>
        <ChipGroup options={[{ key: 'any', label: 'Any' }, { key: '30', label: '30 pcs' }, { key: '50', label: '50 pcs' }, { key: '100', label: '100 pcs' }]} value={[draft.maxMoq ? String(draft.maxMoq) : 'any']} onChange={(v) => { const x = v[v.length - 1]; setDraft({ ...draft, maxMoq: x === 'any' ? undefined : Number(x) }); }} multi={false} />
        <Text role="titleSmall">Price from, per piece, up to</Text>
        <ChipGroup options={[{ key: 'any', label: 'Any' }, { key: '150', label: '₹150' }, { key: '250', label: '₹250' }, { key: '500', label: '₹500' }]} value={[draft.maxPricePaise ? String(draft.maxPricePaise / 100) : 'any']} onChange={(v) => { const x = v[v.length - 1]; setDraft({ ...draft, maxPricePaise: x === 'any' ? undefined : rupees(Number(x)) }); }} multi={false} />
        <Text role="titleSmall">Lead time up to</Text>
        <ChipGroup options={[{ key: 'any', label: 'Any' }, { key: '14', label: '2 weeks' }, { key: '21', label: '3 weeks' }, { key: '30', label: '1 month' }]} value={[draft.maxLeadDays ? String(draft.maxLeadDays) : 'any']} onChange={(v) => { const x = v[v.length - 1]; setDraft({ ...draft, maxLeadDays: x === 'any' ? undefined : Number(x) }); }} multi={false} />
        <Text role="titleSmall">Fabric</Text>
        <ChipGroup options={[{ key: 'any', label: 'Any' }, { key: 'sources', label: 'Can source fabric' }]} value={[draft.fabric ?? 'any']} onChange={(v) => setDraft({ ...draft, fabric: (v[v.length - 1] ?? 'any') as MakerSearch['fabric'] })} multi={false} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'sort'} onClose={() => setSheet(null)} title="Sort makers">
        {(['trust', 'price', 'lead', 'moq'] as const).map((k) => (
          <RadioRow key={k} label={{ trust: 'People you know first', price: 'Lowest price', lead: 'Fastest lead time', moq: 'Smallest minimum order' }[k]} selected={(f.sort ?? 'trust') === k} onPress={() => { setF({ ...f, sort: k }); setSheet(null); }} />
        ))}
      </BottomSheet>
    </>
  );
}

function Work() {
  const toast = useToast();
  const [following, setFollowing] = useState(false);
  const q = useQuery({ queryKey: ['feed', following], queryFn: () => workFeed({ following }) });
  const like = useAction(toggleLike);
  const save = useAction((id: string) => toggleSave('post', id));
  const follow = useAction((id: string) => toggleFollow('maker', id));
  const err = (e: unknown) => toast.show(errorMessage(e), { kind: 'error' });
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Everyone" selected={!following} onPress={() => setFollowing(false)} />
        <Chip label="Makers I follow" selected={following} onPress={() => setFollowing(true)} />
      </View>
      {q.isLoading ? <SkeletonCard lines={4} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data!.length ? (
        <EmptyState pose="shopping" title={following ? 'Nothing from makers you follow yet' : 'No work posted yet'} body={following ? 'Follow makers from their page or from the Everyone feed, and their new work shows up here.' : 'Makers post swatches, products and process videos here.'} action={following ? 'See everyone' : undefined} onAction={() => setFollowing(false)} />
      ) : q.data!.map((vm) => (
        <PostCard key={vm.post.id} vm={vm}
          onLike={() => like.mutate(vm.post.id, { onError: err })}
          onSave={() => save.mutate(vm.post.id, { onSuccess: (on) => toast.show(on ? 'Saved to My Book' : 'Removed from My Book'), onError: err })}
          onFollow={() => follow.mutate(vm.maker.id, { onSuccess: (on) => toast.show(on ? `Following ${vm.maker.businessName}` : `Unfollowed ${vm.maker.businessName}`), onError: err })} />
      ))}
    </>
  );
}

function Materials() {
  const [q, setQ] = useState('');
  const list = useQuery({ queryKey: ['materials', q], queryFn: () => listMaterials(q) });
  return (
    <>
      <SearchBar value={q} onChangeText={setQ} placeholder="Search fabrics, fibres, origin" />
      {list.isLoading ? <SkeletonCard /> : list.isError ? <ErrorState onRetry={() => list.refetch()} /> : !list.data!.length ? (
        <EmptyState pose="swatches" title="No material matches" body="Try a fibre (cotton, silk, linen) or a city." action="Clear search" onAction={() => setQ('')} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
          {list.data!.map((vm) => <MaterialCard key={vm.material.id} vm={vm} />)}
        </View>
      )}
      <Text role="bodySmall" color="onSurfaceVariant">Price ranges are what suppliers list on Threadline (demo data), not market prices.</Text>
    </>
  );
}

/** Craft clusters: a schematic plot from makers' real coordinates (no map tiles needed). */
function MapView() {
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ['clusters'], queryFn: craftClusters });
  const [selected, setSelected] = useState<string | null>(null);
  const bounds = { minLat: 8, maxLat: 30, minLng: 68, maxLng: 90 };
  const W = 340, H = 340;
  const pt = (lat: number, lng: number) => ({ x: ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * W, y: H - ((lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * H });
  const sel = useMemo(() => q.data?.find((c) => c.city === selected), [q.data, selected]);
  if (q.isLoading) return <SkeletonCard lines={6} />;
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />;
  return (
    <>
      <Text role="bodySmall" color="onSurfaceVariant">Craft clusters across India. Tap a cluster to see its makers.</Text>
      <View style={{ alignItems: 'center', borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow, padding: 8 }} accessibilityLabel="Map of craft clusters">
        <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
          <Rect x={0} y={0} width={W} height={H} rx={12} fill={colors.surfaceContainer} />
          {q.data!.map((c) => {
            const p = pt(c.lat, c.lng);
            const r = 6 + Math.min(14, c.makers.length * 3);
            const on = c.city === selected;
            return (
              <React.Fragment key={c.city}>
                <SvgCircle cx={p.x} cy={p.y} r={r} fill={on ? colors.tertiaryContainer : colors.secondary} opacity={on ? 1 : 0.8} onPress={() => setSelected(c.city)} />
                <SvgText x={p.x + r + 3} y={p.y + 4} fontSize={10} fill={colors.onSurface}>{c.city}</SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {q.data!.map((c) => <Chip key={c.city} label={c.city} count={c.makers.length} selected={c.city === selected} onPress={() => setSelected(c.city === selected ? null : c.city)} />)}
      </View>
      {sel ? (
        <>
          <Text role="titleMedium">{sel.city}</Text>
          <Text role="bodySmall" color="onSurfaceVariant">{sel.crafts.join(' · ')}</Text>
          {sel.makers.map((vm) => <MakerCard key={vm.maker.id} vm={vm} compact />)}
        </>
      ) : null}
      <Text role="bodySmall" color="onSurfaceVariant">Schematic view from makers’ locations. A street map is added once a maps key is configured.</Text>
    </>
  );
}
