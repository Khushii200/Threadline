import React from 'react';
import { View } from 'react-native';
import { AppHeader } from '@/features/shell/AppHeader';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { NeedsYou } from '@/features/shell/NeedsYou';
import { useSession } from '@/data/hooks';
import { greeting } from '@/lib/format';
import { Badge, Screen, Text } from '@/ui';

export default function DesignerHome() {
  const { data: session } = useSession();
  const d = session?.activeDesigner;
  return (
    <Screen name="designer-home" header={<AppHeader showLogo />}>
      <View style={{ gap: 4 }}>
        <Text role="headlineSmall" accessibilityRole="header">{greeting()}, {d?.displayName ?? 'there'}</Text>
        {d && d.ordersPlaced === 0 ? <Badge label="First order: platform fee waived" icon="sell" tone="secondary" /> : null}
      </View>
      <NeedsYou />
      <BuildingNext
        title="Your home"
        phase="Phase 3"
        items={[
          'Active projects and live order updates',
          'New work from makers you follow',
          'Recommendations from your circles and Circle Pulse',
          'Recently viewed and saved makers and materials',
          'Guides, and a quick way to start a brief',
        ]}
      />
    </Screen>
  );
}
