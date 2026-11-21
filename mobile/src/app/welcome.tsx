import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, radius } from '@/theme/tokens';
import { Button, Icon, Logo, Mascot, Screen, Text, type IconName } from '@/ui';

const POINTS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'group', title: 'Makers your people trust', body: 'Designers you know vouch for the tailors, printers and weavers they use.' },
  { icon: 'request_quote', title: 'Quotes you can compare', body: 'One brief. Every maker fills the same form, so prices line up.' },
  { icon: 'shield', title: 'Money released as work moves', body: 'Paid into protected payment. Makers get their full quote in stages.' },
];

/** Entry: brand-led, says what Threadline does, one door for sign up and log in. */
export default function Welcome() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Screen
      name="welcome"
      contentStyle={{ paddingTop: insets.top + 8 }}
      footer={
        <>
          <Button label="Get started" variant="spark" size="lg" commits onPress={() => router.push('/login')} />
          <Button label="I already have an account" variant="text" fullWidth onPress={() => router.push('/login')} />
        </>
      }
    >
      <Logo size={26} />
      <View style={{ alignItems: 'center', paddingVertical: 8 }}>
        <Mascot pose="main" height={200} label="The Threadline peacock says hello" />
      </View>
      <View style={{ gap: 8 }}>
        <Text role="labelMedium" color="tertiary">FOR FASHION LABELS AND THE MAKERS BEHIND THEM</Text>
        <Text role="headlineMedium" accessibilityRole="header">Get it made by people your people trust</Text>
        <Text role="bodyLarge" color="onSurfaceVariant">
          Find makers through designers you know, compare clear quotes, and track every stage of production in one thread.
        </Text>
      </View>
      <View style={{ gap: 12, marginTop: 4 }}>
        {POINTS.map((p) => (
          <View key={p.title} style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.secondaryContainer, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={p.icon} color="onSecondaryContainer" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text role="titleSmall">{p.title}</Text>
              <Text role="bodySmall" color="onSurfaceVariant">{p.body}</Text>
            </View>
          </View>
        ))}
      </View>
      <Text role="bodySmall" color="onSurfaceVariant" align="center" style={{ maxWidth: layout.maxContentWidth }}>
        Make things? Makers join the same way and get requests that fit their craft and capacity.
      </Text>
    </Screen>
  );
}
