import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Icon, Mascot, Text } from '@/ui';

/**
 * Honest placeholder for a destination whose screens are scheduled in a later build phase.
 * It never pretends to work: it names what will live here and which phase builds it.
 */
export function BuildingNext({ title, phase, items }: { title: string; phase: string; items: string[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 12, paddingVertical: 24 }}>
      <Mascot pose="working" height={120} label="The peacock at work" />
      <Text role="titleLarge" align="center">{title}</Text>
      <Text role="bodyMedium" color="onSurfaceVariant" align="center">Being built in {phase}. Here is what this tab will hold:</Text>
      <View style={{ alignSelf: 'stretch', gap: 8, padding: 16, borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow }}>
        {items.map((i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <Icon name="pending" size={18} color="onSurfaceVariant" />
            <Text role="bodyMedium" style={{ flex: 1 }}>{i}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
