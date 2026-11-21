import React from 'react';
import { View } from 'react-native';
import { AppHeader } from '@/features/shell/AppHeader';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { NeedsYou } from '@/features/shell/NeedsYou';
import { useSession } from '@/data/hooks';
import { greeting } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Card, Mono, Screen, Text, TrustChip } from '@/ui';

export default function MakerHome() {
  const { colors } = useTheme();
  const { data: session } = useSession();
  const m = session?.activeMaker;
  const free = m ? m.monthlyCapacityPcs - m.capacityCommittedPcs : 0;
  const pct = m && m.monthlyCapacityPcs ? m.capacityCommittedPcs / m.monthlyCapacityPcs : 0;
  return (
    <Screen name="maker-home" header={<AppHeader showLogo />}>
      <View style={{ gap: 6 }}>
        <Text role="headlineSmall" accessibilityRole="header">{greeting()}, {(m?.ownerName || session?.user.fullName || 'there').split(' ')[0]}</Text>
        {m ? <TrustChip kind={m.verificationStatus === 'verified' ? 'verified' : m.verificationStatus === 'pending' ? 'pending' : 'new'} /> : null}
      </View>
      <NeedsYou />
      {m ? (
        <Card>
          <Text role="titleSmall">Capacity this month</Text>
          <View style={{ height: 10, borderRadius: radius.full, backgroundColor: colors.surfaceContainerHighest, overflow: 'hidden' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: m.monthlyCapacityPcs, now: m.capacityCommittedPcs }}>
            <View style={{ width: `${Math.min(100, pct * 100)}%`, height: '100%', backgroundColor: colors.secondary }} />
          </View>
          <Text role="bodySmall" color="onSurfaceVariant">
            <Mono size="monoSmall">{free}</Mono> pieces free of <Mono size="monoSmall">{m.monthlyCapacityPcs}</Mono>. Requests only reach you when they fit.
          </Text>
        </Card>
      ) : null}
      <BuildingNext
        title="Your workshop"
        phase="Phase 4"
        items={['New requests and pending actions with deadlines', 'Active orders and upcoming due dates', 'Payment summary', 'Performance: views, quotes won, completed orders']}
      />
    </Screen>
  );
}
