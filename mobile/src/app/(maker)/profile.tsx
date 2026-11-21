import React from 'react';
import { AppHeader } from '@/features/shell/AppHeader';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { Screen } from '@/ui';

export default function Tab() {
  return (
    <Screen name="(maker)/profile.tsx" header={<AppHeader title="Profile" />}>
      <BuildingNext
        title="Profile"
        phase="Phase 4"
        items={[
          "Business details, services, MOQ, lead times, prices and capacity",
          "Portfolio and posts; share your page on WhatsApp",
          "Verification progress and documents",
          "Growth: views, requests, quotes won, tips",
        ]}
      />
    </Screen>
  );
}
