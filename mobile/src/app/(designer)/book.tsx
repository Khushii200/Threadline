import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { createBoard, moveToBoard, myBook, toggleSave, updateSavedNote } from '@/data/api/designer';
import { errorMessage, useAction } from '@/data/hooks';
import { formatINR } from '@/domain/money';
import { label as statusLabel } from '@/domain/orderMachine';
import type { SavedItem } from '@/domain/types';
import { AppHeader } from '@/features/shell/AppHeader';
import { formatDate } from '@/lib/format';
import { BottomSheet, Button, Card, Chip, EmptyState, ErrorState, KeyValue, ListRow, Mono, RadioRow, Screen, SectionHeader, Segmented, SkeletonCard, Text, TextField, TrustChip, useToast } from '@/ui';

type Tab = 'makers' | 'orders' | 'saved';

/** My Book: every maker, price and lesson, kept. It fills itself after each order. */
export default function Book() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('makers');
  const [boardFilter, setBoardFilter] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['book'], queryFn: myBook });
  const unsave = useAction(({ type, id }: { type: SavedItem['itemType']; id: string }) => toggleSave(type, id));
  const saveNote = useAction(({ id, note }: { id: string; note: string }) => updateSavedNote(id, note));
  const newBoard = useAction(createBoard);
  const move = useAction(({ id, board }: { id: string; board?: string }) => moveToBoard(id, board));
  const [noteFor, setNoteFor] = useState<SavedItem | null>(null);
  const [note, setNote] = useState('');
  const [boardFor, setBoardFor] = useState<SavedItem | null>(null);
  const [boardName, setBoardName] = useState('');
  const [error, setError] = useState<string>();
  const err = (e: unknown) => toast.show(errorMessage(e), { kind: 'error' });

  const b = q.data;
  const inBoard = (s: SavedItem) => !boardFilter || s.boardId === boardFilter;
  return (
    <Screen name="book" header={<AppHeader title="My Book" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Text role="bodyMedium" color="onSurfaceVariant">Every maker, price and lesson, kept. It fills itself after each order, so the next one starts from what you already know.</Text>
      <Segmented value={tab} onChange={setTab} options={[{ key: 'makers', label: 'Makers' }, { key: 'orders', label: 'Orders' }, { key: 'saved', label: 'Saved' }]} />
      {b && b.boards.length ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label="All" selected={!boardFilter} onPress={() => setBoardFilter(null)} />
          {b.boards.map((x) => <Chip key={x.board.id} label={x.board.name} count={x.items} selected={boardFilter === x.board.id} onPress={() => setBoardFilter(x.board.id)} />)}
        </View>
      ) : null}
      {q.isLoading ? <><SkeletonCard /><SkeletonCard /></> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : b ? (
        <>
          {tab === 'makers' && (b.makers.filter((m) => inBoard(m.saved)).length ? b.makers.filter((m) => inBoard(m.saved)).map((m) => (
            <Card key={m.saved.id}>
              <Text role="titleMedium" onPress={() => router.push({ pathname: '/maker/[id]', params: { id: m.card.maker.id } })}>{m.card.maker.businessName}</Text>
              <Text role="bodySmall" color="onSurfaceVariant">{m.card.maker.crafts.join(', ')} · {m.card.maker.city}</Text>
              {m.myVouch ? <TrustChip kind={m.myVouch.kind === 'order_backed' ? 'order_backed' : 'outside'} detail={m.myVouch.kind === 'order_backed' ? 'You vouched, order-backed' : 'You vouched, outside Threadline'} compact /> : null}
              {m.lastOrder && m.lastQuote ? (
                <>
                  <KeyValue k="You paid, landed" v={`${formatINR(m.lastQuote.landedPerPiecePaise)}/pc`} mono />
                  <KeyValue k="Quantity" v={`${m.lastOrder.quantity} pcs`} mono />
                  <KeyValue k="Took" v={m.lastOrder.deliveredAt ? ((days) => (days < 1 ? 'Under a day' : `${days} days`))(Math.round((new Date(m.lastOrder.deliveredAt).getTime() - new Date(m.lastOrder.createdAt).getTime()) / 86400000)) : statusLabel(m.lastOrder.status)} mono />
                  {m.lastOrder.acceptedQuantity != null ? <KeyValue k="Accepted" v={`${m.lastOrder.acceptedQuantity} of ${m.lastOrder.quantity}`} mono /> : null}
                </>
              ) : m.lastQuoteNotBooked ? (
                <Text role="bodySmall">Quoted <Mono size="monoSmall">{formatINR(m.lastQuoteNotBooked.landedPerPiecePaise)}/pc</Mono> landed. You did not book.</Text>
              ) : m.card.maker.verificationStatus === 'unclaimed' ? (
                <Text role="bodySmall" color="onSurfaceVariant">Not on Threadline yet, so there are no price records here.</Text>
              ) : null}
              {m.saved.note || m.notes.length ? <Text role="bodySmall">Your note: {m.saved.note ?? m.notes[0]?.body}</Text> : null}
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                {m.lastOrder && ['closed', 'reviewed', 'accepted'].includes(m.lastOrder.status) ? <Button label="Reorder" variant="tonal" size="sm" icon="restart_alt" onPress={() => router.push({ pathname: '/reorder/[orderId]', params: { orderId: m.lastOrder!.id } })} /> : null}
                {m.lastOrder ? <Button label="Order record" variant="text" size="sm" onPress={() => router.push({ pathname: '/order/[id]', params: { id: m.lastOrder!.id } })} /> : null}
                <Button label={m.saved.note ? 'Edit note' : 'Add note'} variant="text" size="sm" onPress={() => { setNoteFor(m.saved); setNote(m.saved.note ?? ''); }} />
                <Button label="Board" variant="text" size="sm" onPress={() => setBoardFor(m.saved)} />
                <Button label="Remove" variant="text" size="sm" onPress={() => unsave.mutate({ type: 'maker', id: m.card.maker.id }, { onSuccess: () => toast.show(`${m.card.maker.businessName} removed`, { action: { label: 'Undo', onPress: () => unsave.mutate({ type: 'maker', id: m.card.maker.id }) } }), onError: err })} />
              </View>
            </Card>
          )) : <EmptyState pose="swatches" title="No makers saved yet" body="Tap the bookmark on any maker and they wait for you here, with prices and notes from every order." action="Find makers" onAction={() => router.push('/(designer)/discover')} />)}

          {tab === 'orders' && (
            <>
              {b.orders.length ? b.orders.map(({ order, maker, brief, quote }) => (
                <ListRow key={order.id} icon="package_2" title={`${brief.title} · ${maker.businessName}`} subtitle={`${order.code} · ${order.quantity} pcs · ${formatINR(quote.landedPerPiecePaise)}/pc · ${statusLabel(order.status)}`} onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })} />
              )) : <EmptyState pose={null} compact title="No orders yet" body="Finished orders are saved here automatically: maker, price, quantity, lead time and your notes." />}
              {b.quotes.length ? (
                <>
                  <SectionHeader title="Quote records" subtitle="Every quote you received, booked or not" />
                  {b.quotes.map(({ quote, maker, brief }) => (
                    <ListRow key={quote.id} icon="request_quote" title={`${maker.businessName} · ${formatINR(quote.landedPerPiecePaise)}/pc`} subtitle={`${brief.title} · ${quote.quantity} pcs · ${quote.leadTimeDays} days · ${formatDate(quote.createdAt)} · ${quote.status.replace('_', ' ')}`} onPress={() => router.push({ pathname: '/brief/[id]', params: { id: brief.id } })} />
                  ))}
                </>
              ) : null}
            </>
          )}

          {tab === 'saved' && (
            <>
              <SectionHeader title="Materials" />
              {b.materials.filter((x) => inBoard(x.saved)).length ? b.materials.filter((x) => inBoard(x.saved)).map(({ saved, material }) => (
                <ListRow key={saved.id} icon="texture" title={material.name} subtitle={`${material.fibre} · ${material.originCity}`} onPress={() => router.push({ pathname: '/material/[id]', params: { id: material.id } })} />
              )) : <Text role="bodySmall" color="onSurfaceVariant">Save fabrics from Discover → Materials.</Text>}
              <SectionHeader title="Work you saved" />
              {b.posts.filter((x) => inBoard(x.saved)).length ? b.posts.filter((x) => inBoard(x.saved)).map(({ saved, post }) => (
                <ListRow key={saved.id} icon="photo_library" title={post.title} subtitle={post.madeWithTags.join(', ')} onPress={() => router.push({ pathname: '/maker/[id]', params: { id: post.makerId } })} />
              )) : <Text role="bodySmall" color="onSurfaceVariant">Save pieces from the Work feed.</Text>}
              <SectionHeader title="Answers from circles" />
              {b.answers.length ? b.answers.map((a) => <ListRow key={a.post.id} icon="forum" title={a.post.body} subtitle={`${a.author.name} · ${a.circle.name}`} onPress={() => router.push({ pathname: '/circle/[id]', params: { id: a.circle.id } })} />) : <Text role="bodySmall" color="onSurfaceVariant">Save useful answers from your circles.</Text>}
              <Button label="New board" variant="outlined" icon="add" onPress={() => setBoardFor({ id: '', designerId: '', itemType: 'maker', itemId: '', createdAt: '' })} />
            </>
          )}
        </>
      ) : null}

      <BottomSheet visible={!!noteFor} onClose={() => setNoteFor(null)} title="Your note" footer={
        <Button label="Save note" size="lg" loading={saveNote.isPending} onPress={() => saveNote.mutate({ id: noteFor!.id, note }, { onSuccess: () => { setNoteFor(null); toast.show('Note saved'); }, onError: err })} />
      }>
        <TextField label="What to remember next time" multiline value={note} onChangeText={setNote} placeholder="e.g. Second colour runs deep, ask for a lighter strike." />
      </BottomSheet>

      <BottomSheet visible={!!boardFor} onClose={() => { setBoardFor(null); setError(undefined); }} title={boardFor?.id ? 'Move to a board' : 'New board'}>
        {boardFor?.id ? (
          <>
            <RadioRow label="No board" selected={!boardFor.boardId} onPress={() => move.mutate({ id: boardFor.id }, { onSuccess: () => { setBoardFor(null); toast.show('Removed from board'); }, onError: err })} />
            {(b?.boards ?? []).map((x) => <RadioRow key={x.board.id} label={x.board.name} selected={boardFor.boardId === x.board.id} onPress={() => move.mutate({ id: boardFor.id, board: x.board.id }, { onSuccess: () => { setBoardFor(null); toast.show(`Moved to ${x.board.name}`); }, onError: err })} />)}
          </>
        ) : null}
        <TextField label="New board name" value={boardName} onChangeText={(t) => { setBoardName(t); setError(undefined); }} error={error} placeholder="e.g. SS27 indigo" />
        <Button label="Create board" variant="tonal" loading={newBoard.isPending} onPress={() => newBoard.mutate(boardName, {
          onSuccess: (nb) => { setBoardName(''); if (boardFor?.id) move.mutate({ id: boardFor.id, board: nb.id }); setBoardFor(null); toast.show(`Board “${nb.name}” created`); },
          onError: (e) => setError(errorMessage(e)),
        })} />
      </BottomSheet>
    </Screen>
  );
}
