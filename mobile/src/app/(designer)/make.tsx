import React from 'react';
import { AppHeader } from '@/features/shell/AppHeader';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { Screen } from '@/ui';

export default function Tab() {
  return (
    <Screen name="(designer)/make.tsx" header={<AppHeader title="Make" />}>
      <BuildingNext
        title="Make"
        phase="Phase 3"
        items={[
          "Projects list, sorted by whose turn it is",
          "Guided 8-step brief builder with the optional budget check",
          "Vouched shortlist, quotes compare, trial samples, book and pay",
          "Order Threads with sample approval, delays, inspection and problems",
        ]}
      />
    </Screen>
  );
}
