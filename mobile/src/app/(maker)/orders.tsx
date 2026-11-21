import React from 'react';
import { AppHeader } from '@/features/shell/AppHeader';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { Screen } from '@/ui';

export default function Tab() {
  return (
    <Screen name="(maker)/orders.tsx" header={<AppHeader title="Orders" />}>
      <BuildingNext
        title="Orders"
        phase="Phase 4"
        items={[
          "Confirm orders within the window",
          "Stage updates with photos and video, samples and corrections",
          "Post a delay with a new date and reason",
          "Dispatch with count, photos and tracking",
        ]}
      />
    </Screen>
  );
}
