import React from 'react';
import { AppHeader } from '@/features/shell/AppHeader';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { Screen } from '@/ui';

export default function Tab() {
  return (
    <Screen name="(maker)/payments.tsx" header={<AppHeader title="Payments" />}>
      <BuildingNext
        title="Payments"
        phase="Phase 4"
        items={[
          "Total earned, pending, advance received, balance due, released",
          "Every transaction, linked to its order milestone",
          "Monthly statement and payout account",
        ]}
      />
    </Screen>
  );
}
