import React, { useState } from 'react';
import { Image, Platform, Pressable, Share, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { addPortfolio, createPost, deletePost, getMakerSelf, growthStats, removePortfolio, saveMakerProfile, uploadDocument } from '@/data/api/maker';
import { errorMessage, useAction } from '@/data/hooks';
import { CRAFTS } from '@/domain/catalog';
import { formatINR, rupees } from '@/domain/money';
import { pickDocument, pickPhotos } from '@/features/maker/useUpload';
import { AppHeader } from '@/features/shell/AppHeader';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Badge, BottomSheet, Button, Card, ChipGroup, ConfirmDialog, ErrorState, Icon, KeyValue, Mono, Notice, Screen, SectionHeader, Segmented, SkeletonCard, Swatch, Text, TextField, TrustChip, useToast } from '@/ui';

const CHECK_LABEL = { id: 'ID checked', business: 'Business proof checked', unit_visit: 'Unit visited', video_call: 'Video check of the unit', first_orders: 'First orders completed well' } as const;

/** Profile + Growth (decision D1: Growth lives here). What designers see, and how to be found. */
export default function MakerProfileTab() {
  const { colors } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['maker-self'], queryFn: getMakerSelf });
  const g = useQuery({ queryKey: ['growth'], queryFn: growthStats });
  const [tab, setTab] = useState<'page' | 'growth' | 'verify'>('page');
  const [sheet, setSheet] = useState<null | 'terms' | 'post'>(null);
  const save = useAction((p: Parameters<typeof saveMakerProfile>[0]) => saveMakerProfile(p));
  const addPhoto = useAction(addPortfolio);
  const rmPhoto = useAction(removePortfolio);
  const post = useAction(createPost);
  const rmPost = useAction(deletePost);
  const doc = useAction(uploadDocument);
  const [terms, setTerms] = useState({ moq: '', lead: '', min: '', max: '', capacity: '', about: '', crafts: [] as string[] });
  const [np, setNp] = useState({ kind: 'product' as 'product' | 'swatch' | 'process_video', title: '', price: '', moq: '', uri: '', tags: [] as string[] });
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const err = (e: unknown) => toast.show(errorMessage(e), { kind: 'error' });

  if (q.isLoading) return <Screen name="maker-profile" header={<AppHeader title="Profile" />}><SkeletonCard lines={5} /></Screen>;
  if (q.isError || !q.data) return <Screen name="maker-profile" header={<AppHeader title="Profile" />}><ErrorState onRetry={() => q.refetch()} /></Screen>;
  const s = q.data;
  const m = s.maker;
  const publicUrl = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname.split('/').slice(0, -1).join('/')}/m/${m.slug}`.replace(/([^:])\/\//g, '$1/') : `threadline://m/${m.slug}`;

  const share = async () => {
    try { await Share.share({ message: `${m.businessName} on Threadline: ${m.crafts.join(', ')} in ${m.city}. See my work and request a quote: ${publicUrl}` }); }
    catch { toast.show('Could not open sharing on this device.', { kind: 'error' }); }
  };
  const openTerms = () => { setTerms({ moq: String(m.moq || ''), lead: String(m.leadTimeDays || ''), min: m.priceMinPaise ? String(m.priceMinPaise / 100) : '', max: m.priceMaxPaise ? String(m.priceMaxPaise / 100) : '', capacity: String(m.monthlyCapacityPcs || ''), about: m.about ?? '', crafts: m.crafts }); setError(undefined); setSheet('terms'); };
  const pickPostMedia = async () => { try { const [p] = await pickPhotos(1); if (p) setNp((x) => ({ ...x, uri: p.uri })); } catch (e) { err(e); } };
  const addPhotos = async () => { try { for (const p of await pickPhotos(5)) await addPhoto.mutateAsync({ uri: p.uri, caption: p.name.replace(/\.\w+$/, '') }); } catch (e) { err(e); } };
  const addDoc = async (docType: 'id' | 'business_proof' | 'gst') => { try { const d = await pickDocument(); if (d) { await doc.mutateAsync({ docType, uri: d.uri, fileName: d.name, size: d.size }); toast.show('Uploaded privately.'); } } catch (e) { err(e); } };

  return (
    <Screen name="maker-profile" header={<AppHeader title="Profile" />} onRefresh={() => { q.refetch(); g.refetch(); }} refreshing={q.isRefetching}>
      <View style={{ gap: 4 }}>
        <Text role="headlineSmall">{m.businessName}</Text>
        <Text role="bodySmall" color="onSurfaceVariant">{m.crafts.join(', ')} · {m.area ? `${m.area}, ` : ''}{m.city}</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <TrustChip kind={m.verificationStatus === 'verified' ? 'verified' : m.verificationStatus === 'pending' ? 'pending' : 'new'} />
          <TrustChip kind="network" detail={`${s.vouches.length} ${s.vouches.length === 1 ? 'vouch' : 'vouches'}`} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button label="Share on WhatsApp" variant="tonal" icon="share" fullWidth onPress={share} /></View>
        <View style={{ flex: 1 }}><Button label="View public page" variant="outlined" icon="open_in_new" fullWidth onPress={() => router.push({ pathname: '/m/[slug]', params: { slug: m.slug } })} /></View>
      </View>
      <Segmented value={tab} onChange={setTab} options={[{ key: 'page', label: 'My page' }, { key: 'growth', label: 'Growth' }, { key: 'verify', label: 'Verification' }]} />

      {tab === 'page' && (
        <>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text role="titleSmall" style={{ flex: 1 }}>Order terms</Text><Button label="Edit" variant="text" size="sm" onPress={openTerms} /></View>
            <KeyValue k="Minimum order" v={`${m.moq} pcs`} mono />
            <KeyValue k="Lead time" v={`${m.leadTimeDays} days`} mono />
            <KeyValue k="Usual price" v={`${formatINR(m.priceMinPaise)} to ${formatINR(m.priceMaxPaise)} / ${m.priceUnit}`} mono />
            <KeyValue k="Capacity this month" v={`${m.monthlyCapacityPcs - m.capacityCommittedPcs} of ${m.monthlyCapacityPcs} pcs free`} mono />
            <Text role="bodySmall" color="onSurfaceVariant">These decide which briefs reach you. You will not get requests below your minimum or beyond your capacity.</Text>
          </Card>
          {m.about ? <Text role="bodyMedium">{m.about}</Text> : null}
          <SectionHeader title="Photos of your work" action="Add photos" onAction={addPhotos} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {s.portfolio.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Remove ${p.caption}`} onLongPress={() => rmPhoto.mutate(p.id, { onSuccess: () => toast.show('Photo removed'), onError: err })} style={{ width: '31%', gap: 2 }}>
                {p.mediaUri ? <Image source={{ uri: p.mediaUri }} style={{ width: '100%', height: 96, borderRadius: radius.md }} /> : <Swatch tone={p.tone} seed={p.id} height={96} label={p.caption} />}
                <Text role="labelSmall" numberOfLines={1}>{p.caption}</Text>
              </Pressable>
            ))}
          </View>
          <Text role="bodySmall" color="onSurfaceVariant">Press and hold a photo to remove it.</Text>
          <SectionHeader title="Posts" subtitle="Swatches, products and process videos reach your followers and the Work feed." action="New post" onAction={() => { setNp({ kind: 'product', title: '', price: '', moq: '', uri: '', tags: m.crafts.slice(0, 1) }); setError(undefined); setSheet('post'); }} />
          {s.posts.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              {p.mediaUri ? <Image source={{ uri: p.mediaUri }} style={{ width: 56, height: 56, borderRadius: radius.sm }} /> : <Swatch tone={p.tone} seed={p.id} height={56} style={{ width: 56 }} showPlaceholderTag={false} />}
              <View style={{ flex: 1 }}>
                <Text role="bodyMedium" numberOfLines={1}>{p.title}</Text>
                <Text role="bodySmall" color="onSurfaceVariant">{p.fromPricePaise ? `from ${formatINR(p.fromPricePaise)}` : p.kind.replace('_', ' ')}{p.moq ? ` · MOQ ${p.moq}` : ''}</Text>
              </View>
              <Button label="Delete" variant="text" size="sm" onPress={() => setConfirmDel(p.id)} />
            </View>
          ))}
          <SectionHeader title="Vouches" />
          {s.vouches.length ? s.vouches.map(({ vouch, by }) => (
            <View key={vouch.id} style={{ gap: 2 }}>
              <Text role="bodyMedium">“{vouch.line}”</Text>
              <Text role="bodySmall" color="onSurfaceVariant">{by.name}{by.detail ? `, ${by.detail}` : ''}</Text>
              <TrustChip kind={vouch.kind === 'order_backed' ? 'order_backed' : 'outside'} compact />
            </View>
          )) : <Text role="bodySmall" color="onSurfaceVariant">Vouches come from designers who have worked with you. You cannot vouch for yourself.</Text>}
        </>
      )}

      {tab === 'growth' && (g.data ? (
        <>
          <Text role="bodySmall" color="onSurfaceVariant">All time, from real activity on Threadline (demo data).</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {([['Page views', g.data.stats.views], ['Requests received', g.data.stats.requests], ['Quotes sent', g.data.stats.quotes], ['Quotes won', g.data.stats.won], ['Orders completed', g.data.stats.completed], ['Followers', g.data.stats.followers]] as const).map(([l, v]) => (
              <View key={l} style={{ width: '31.5%', padding: 12, borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow, gap: 2 }}>
                <Mono size="monoLarge">{v}</Mono>
                <Text role="labelSmall" color="onSurfaceVariant">{l}</Text>
              </View>
            ))}
          </View>
          {g.data.stats.rating ? <Text role="bodyMedium">Rating from order reviews: <Mono>{g.data.stats.rating.toFixed(1)}★</Mono></Text> : null}
          <SectionHeader title="Tips to get more requests" />
          {g.data.tips.length ? g.data.tips.map((t) => (
            <View key={t.text} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}><Icon name={t.icon} color="secondary" /><Text role="bodyMedium" style={{ flex: 1 }}>{t.text}</Text></View>
          )) : <Text role="bodyMedium">Your page is in great shape.</Text>}
          <Card tone="surfaceContainerLowest" outlined>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="campaign" color="onSurfaceVariant" /><Text role="titleSmall" style={{ flex: 1 }}>Boost your page</Text><Badge label="Coming later" tone="neutral" /></View>
            <Text role="bodySmall" color="onSurfaceVariant">Paid placement in Discover, for well-rated makers only. Always labelled Sponsored and never placed in vouched shortlists or request matching.{g.data.promotionsEnabled ? '' : ' Not switched on yet.'}</Text>
          </Card>
        </>
      ) : <SkeletonCard />)}

      {tab === 'verify' && (
        <>
          <Card>
            <Text role="titleSmall">{m.verificationStatus === 'verified' ? 'Verified' : m.verificationStatus === 'pending' ? 'Verification in progress' : 'Not verified yet'}</Text>
            <Text role="bodySmall" color="onSurfaceVariant">The Verified badge is given by the Threadline team after checks. It is never automatic.</Text>
            {(['id', 'business', 'unit_visit', 'first_orders'] as const).map((k) => {
              const c = s.checks.find((x) => x.kind === k && x.passed);
              return <View key={k} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name={c ? 'check_circle' : 'radio_button_unchecked'} color={c ? 'secondary' : 'outline'} filled={!!c} size={20} /><Text role="bodyMedium">{CHECK_LABEL[k]}</Text></View>;
            })}
          </Card>
          {([['id', 'ID proof'], ['business_proof', 'Business proof'], ['gst', 'GST certificate (optional)']] as const).map(([k, l]) => {
            const d = s.documents.find((x) => x.docType === k);
            return (
              <View key={k} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 56 }}>
                <Icon name={d ? 'description' : 'upload_file'} color="onSurfaceVariant" />
                <View style={{ flex: 1 }}>
                  <Text role="bodyMedium">{l}</Text>
                  <Text role="bodySmall" color="onSurfaceVariant">{d ? `${d.fileName} · ${d.status === 'accepted' ? 'checked' : d.status === 'rejected' ? 'not accepted, upload again' : 'waiting for our team'}` : 'Not uploaded'}</Text>
                </View>
                <Button label={d ? 'Replace' : 'Upload'} variant="outlined" size="sm" onPress={() => addDoc(k)} />
              </View>
            );
          })}
          <Notice tone="info" icon="lock">Documents are private: only you and the Threadline team can open them. Our field team visits or video-calls your unit before the badge.</Notice>
          <SectionHeader title="Payouts" />
          <Text role="bodyMedium">{s.payout ? (s.payout.upiId ?? `Bank ••${s.payout.accountLast4}`) : 'No payout account yet'}</Text>
          <Button label="Manage in Payments" variant="text" size="sm" onPress={() => router.push('/(maker)/payments')} />
        </>
      )}

      <BottomSheet visible={sheet === 'terms'} onClose={() => setSheet(null)} title="Order terms" footer={
        <Button label="Save changes" size="lg" loading={save.isPending} onPress={() => save.mutate({ moq: Number(terms.moq) || undefined, leadTimeDays: Number(terms.lead) || undefined, priceMinPaise: Number(terms.min) ? rupees(Number(terms.min)) : undefined, priceMaxPaise: Number(terms.max) ? rupees(Number(terms.max)) : undefined, monthlyCapacityPcs: Number(terms.capacity) || undefined, about: terms.about, crafts: terms.crafts }, {
          onSuccess: () => { setSheet(null); toast.show('Saved. New terms apply to the next requests.'); }, onError: (e) => setError(errorMessage(e)),
        })} />}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextField label="Minimum" mono keyboardType="number-pad" suffix="pcs" value={terms.moq} onChangeText={(v) => setTerms({ ...terms, moq: v })} containerStyle={{ flex: 1 }} />
          <TextField label="Lead time" mono keyboardType="number-pad" suffix="days" value={terms.lead} onChangeText={(v) => setTerms({ ...terms, lead: v })} containerStyle={{ flex: 1 }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextField label="Lowest price" prefix="₹" mono keyboardType="numeric" value={terms.min} onChangeText={(v) => setTerms({ ...terms, min: v })} containerStyle={{ flex: 1 }} />
          <TextField label="Highest price" prefix="₹" mono keyboardType="numeric" value={terms.max} onChangeText={(v) => setTerms({ ...terms, max: v })} containerStyle={{ flex: 1 }} />
        </View>
        <TextField label="Pieces you can take on this month" mono keyboardType="number-pad" suffix="pcs" value={terms.capacity} onChangeText={(v) => setTerms({ ...terms, capacity: v })} />
        <Text role="labelLarge">Crafts</Text>
        <ChipGroup options={CRAFTS} value={terms.crafts} onChange={(v) => setTerms({ ...terms, crafts: v })} />
        <TextField label="About your work" multiline value={terms.about} onChangeText={(v) => setTerms({ ...terms, about: v })} />
        {error ? <Text role="bodySmall" color="error">{error}</Text> : null}
      </BottomSheet>

      <BottomSheet visible={sheet === 'post'} onClose={() => setSheet(null)} title="New post" footer={
        <Button label="Post" size="lg" loading={post.isPending} onPress={() => post.mutate({ kind: np.kind, title: np.title, mediaUri: np.uri || undefined, fromPricePaise: Number(np.price) ? rupees(Number(np.price)) : undefined, moq: Number(np.moq) || undefined, madeWithTags: np.tags }, {
          onSuccess: () => { setSheet(null); toast.show('Posted. It reaches your followers and the Work feed.'); }, onError: (e) => setError(errorMessage(e)),
        })} />}>
        <Segmented value={np.kind} onChange={(k) => setNp({ ...np, kind: k })} options={[{ key: 'product', label: 'Product' }, { key: 'swatch', label: 'Swatch' }, { key: 'process_video', label: 'Process' }]} />
        {np.uri ? <Image source={{ uri: np.uri }} style={{ height: 160, borderRadius: radius.md }} accessibilityLabel="Post photo" /> : null}
        <Button label={np.uri ? 'Change photo or video' : 'Add a photo or video'} variant="outlined" icon="photo_camera" onPress={pickPostMedia} />
        <TextField label="What is it" value={np.title} onChangeText={(v) => { setNp({ ...np, title: v }); setError(undefined); }} placeholder="e.g. Indigo dabu on mul" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextField label="Price from" optional prefix="₹" mono keyboardType="numeric" value={np.price} onChangeText={(v) => setNp({ ...np, price: v })} containerStyle={{ flex: 1 }} helper="Shown as “from”." />
          <TextField label="Smallest order" optional mono keyboardType="number-pad" value={np.moq} onChangeText={(v) => setNp({ ...np, moq: v })} containerStyle={{ flex: 1 }} />
        </View>
        <Text role="labelLarge">Made with</Text>
        <ChipGroup options={CRAFTS} value={np.tags} onChange={(v) => setNp({ ...np, tags: v.slice(0, 3) })} />
        <Text role="bodySmall" color="onSurfaceVariant">Do not post a designer’s own design without asking them. Use your own samples.</Text>
        {error ? <Text role="bodySmall" color="error">{error}</Text> : null}
      </BottomSheet>

      <ConfirmDialog visible={!!confirmDel} title="Delete this post?" body="It disappears from the Work feed and your page." confirmLabel="Delete post" destructive onCancel={() => setConfirmDel(null)}
        onConfirm={() => rmPost.mutate(confirmDel!, { onSuccess: () => { setConfirmDel(null); toast.show('Post deleted'); }, onError: err })} />
    </Screen>
  );
}
