import React from 'react';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { Screen, TopBar } from '@/ui';

export default function Messages() {
  return (
    <Screen name="messages" header={<TopBar title="Messages" />}>
      <BuildingNext
        title="Messages"
        phase="Phase 3"
        items={['Ask a maker anything before you book; phone numbers stay hidden until booking', 'Once an order starts, the conversation moves into its Order Thread', 'Files and photos, kept on record']}
      />
    </Screen>
  );
}
