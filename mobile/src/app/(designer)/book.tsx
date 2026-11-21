import React from 'react';
import { AppHeader } from '@/features/shell/AppHeader';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { Screen } from '@/ui';

export default function Tab() {
  return (
    <Screen name="(designer)/book.tsx" header={<AppHeader title="My Book" />}>
      <BuildingNext
        title="My Book"
        phase="Phase 3"
        items={[
          "Saved makers and materials, boards and notes",
          "Past and active orders with price, lead time and Made With tags",
          "Quote records",
          "One-tap reorder with a prefilled brief",
        ]}
      />
    </Screen>
  );
}
