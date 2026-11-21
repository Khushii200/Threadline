import React from 'react';
import { AppHeader } from '@/features/shell/AppHeader';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { Screen } from '@/ui';

export default function Tab() {
  return (
    <Screen name="(designer)/circles.tsx" header={<AppHeader title="Circles" />}>
      <BuildingNext
        title="Circles"
        phase="Phase 3"
        items={[
          "Your circles, suggested circles and join with a code",
          "Vouches feed and weekly Circle Pulse",
          "Ask the circle, vouch a maker, invite friends",
        ]}
      />
    </Screen>
  );
}
