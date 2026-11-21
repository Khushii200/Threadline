import React from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, EmptyState, Mascot, Screen, Text, TopBar } from '@/ui';

/** Short, practical guides (IA: Learn lives in guides for now). Content is editorial, not data. */
const GUIDES: Record<string, { title: string; sections: { h: string; p: string }[] }> = {
  'first-brief': {
    title: 'Writing your first brief',
    sections: [
      { h: 'Say what you want made', p: 'Name the product and add a photo or sketch. One clear reference beats five vague ones.' },
      { h: 'Quantity and sizes', p: 'Give the total and the size split. Makers price setup once, so more pieces usually means a lower price per piece.' },
      { h: 'Who supplies the fabric', p: 'If you send fabric, makers quote job work only. If they source it, the quote includes fabric, so it will look higher.' },
      { h: 'Target price and deadline', p: 'A target helps makers say early if it is not realistic. Leave a week of buffer for samples.' },
      { h: 'Tech pack, or the guided spec', p: 'No tech pack? The guided questions are enough to get comparable quotes.' },
    ],
  },
  'block-print': {
    title: 'How block printing works',
    sections: [
      { h: 'One block per colour', p: 'Each colour is printed with its own hand-carved block, so two colours means two passes.' },
      { h: 'Drying between colours', p: 'Each colour has to dry, often a full day, before the next goes on. Plan a day per colour.' },
      { h: 'Pre-wash your fabric', p: 'Washed fabric takes colour evenly. Ask the maker whether they wash it or you should.' },
      { h: 'Small differences are the craft', p: 'Slight shifts between pieces are normal in hand printing. Agree what is acceptable when you approve the sample.' },
    ],
  },
  'protected-payment': {
    title: 'How protected payment works',
    sections: [
      { h: 'You pay into protected payment', p: 'Your payment is held by a licensed payment partner, not paid straight to the maker.' },
      { h: 'Released as the work moves', p: 'An advance for material when the maker confirms, the next part when you approve the sample, the balance when you accept delivery.' },
      { h: 'The maker receives the full quote', p: 'Threadline’s fee is paid by you, shown separately, and never taken from the maker.' },
      { h: 'If something goes wrong', p: 'Report a problem with photos. Only the disputed part is held while the maker offers a fix, and Threadline decides if you cannot agree.' },
    ],
  },
};

export default function Guide() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const g = GUIDES[slug];
  if (!g) return <Screen name="guide" header={<TopBar />}><EmptyState title="Guide not found" body="This guide may have moved." action="Back" onAction={() => router.back()} /></Screen>;
  return (
    <Screen name="guide" header={<TopBar title="Guide" />} footer={<Button label="Start a brief" size="lg" onPress={() => router.push('/brief/new')} />}>
      <View style={{ alignItems: 'center' }}><Mascot pose="working" height={100} /></View>
      <Text role="headlineSmall">{g.title}</Text>
      {g.sections.map((s, i) => (
        <View key={s.h} style={{ gap: 4 }}>
          <Text role="titleSmall">{i + 1}. {s.h}</Text>
          <Text role="bodyMedium" color="onSurfaceVariant">{s.p}</Text>
        </View>
      ))}
    </Screen>
  );
}
