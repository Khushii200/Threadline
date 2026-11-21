import React from 'react';
import { AppHeader } from '@/features/shell/AppHeader';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { Screen } from '@/ui';

export default function Tab() {
  return (
    <Screen name="(maker)/requests.tsx" header={<AppHeader title="Requests" />}>
      <BuildingNext
        title="Requests"
        phase="Phase 4"
        items={[
          "Requests matched to your craft, minimum and free capacity",
          "Ask a question, decline (never shown to the designer) or quote",
          "Structured quote builder: you receive your full quote",
          "Your position when not chosen",
        ]}
      />
    </Screen>
  );
}
