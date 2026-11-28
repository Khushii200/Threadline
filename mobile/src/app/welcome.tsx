import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Icon, Logo, Mascot, Screen, Text, type IconName } from '@/ui';

export type JoinAs = 'designer' | 'maker' | 'ops';

const DOORS: { as: Exclude<JoinAs, 'ops'>; icon: IconName; title: string; body: string; points: string[] }[] = [
  {
    as: 'designer', icon: 'checkroom', title: 'I’m a designer',
    body: 'I want my collection made.',
    points: ['Find makers designers you know trust', 'Compare clear quotes', 'Track every stage of production'],
  },
  {
    as: 'maker', icon: 'chat', title: 'I’m a maker',
    body: 'I make clothes, prints or fabric. I use Threadline on WhatsApp, no app needed.',
    points: ['Requests that fit your craft arrive on WhatsApp', 'Quote and send updates by replying', 'Get your full quote, paid in stages'],
  },
];

/** Entry: the first thing anyone sees is which side of Threadline they are here for. */
export default function Welcome() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const go = (as: JoinAs) => router.push({ pathname: '/login', params: { as } });

  return (
    <Screen name="welcome" contentStyle={{ paddingTop: insets.top + 8 }}>
      <Logo size={26} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Mascot pose="main" height={96} label="The Threadline peacock says hello" />
        <View style={{ flex: 1, gap: 4 }}>
          <Text role="headlineSmall" accessibilityRole="header">Welcome to Threadline</Text>
          <Text role="bodyMedium" color="onSurfaceVariant">Fashion labels and the makers behind them, connected through people they trust.</Text>
        </View>
      </View>

      <Text role="titleMedium" style={{ marginTop: 8 }}>How do you want to use Threadline?</Text>
      {DOORS.map((d) => (
        <Pressable
          key={d.as}
          accessibilityRole="button"
          accessibilityLabel={`${d.title}. ${d.body}`}
          onPress={() => go(d.as)}
          style={({ pressed }) => ({
            gap: 12, padding: 16, borderRadius: radius.lg, borderWidth: 1,
            borderColor: pressed ? colors.primary : colors.outlineVariant,
            backgroundColor: pressed ? colors.primaryContainer : colors.surfaceContainerLowest,
          })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.secondaryContainer, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={d.icon} color="onSecondaryContainer" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text role="titleMedium">{d.title}</Text>
              <Text role="bodySmall" color="onSurfaceVariant">{d.body}</Text>
            </View>
            <Icon name="arrow_forward" color="primary" />
          </View>
          <View style={{ gap: 6 }}>
            {d.points.map((p) => (
              <View key={p} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Icon name="check" size={16} color="secondary" />
                <Text role="bodySmall" style={{ flex: 1 }}>{p}</Text>
              </View>
            ))}
          </View>
        </Pressable>
      ))}

      <Text role="bodySmall" color="onSurfaceVariant" align="center">New or returning, start here. You log in with your phone number on the next step.</Text>
      <Pressable accessibilityRole="button" hitSlop={12} onPress={() => go('ops')} style={{ alignSelf: 'center', paddingVertical: 8 }}>
        <Text role="labelMedium" color="primary" style={{ textDecorationLine: 'underline' }}>Threadline team login</Text>
      </Pressable>
    </Screen>
  );
}
