import React from 'react';
import { AppHeader } from '@/features/shell/AppHeader';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { Screen } from '@/ui';

export default function Tab() {
  return (
    <Screen name="(designer)/discover.tsx" header={<AppHeader title="Discover" />}>
      <BuildingNext
        title="Discover"
        phase="Phase 3"
        items={[
          "Search makers by name, craft, service or city, with filters for MOQ, price, lead time and fabric",
          "Work feed with Made With tags, likes, saves and follows",
          "Materials library with swatch requests",
          "Craft-cluster map",
          "Trust chips: vouched by people you know, friends of your circle, Verified, order-backed",
        ]}
      />
    </Screen>
  );
}
