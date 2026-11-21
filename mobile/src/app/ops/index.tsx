import React, { useState } from 'react';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { signOut } from '@/data/api/auth';
import { resetAfterSignOut, useAction, useSession } from '@/data/hooks';
import { BuildingNext } from '@/features/shell/BuildingNext';
import { Badge, Button, ConfirmDialog, Logo, Screen, Text, TopBar } from '@/ui';

/** Threadline Ops: restricted. Reached only by ops/pm/admin accounts (route guard + API checks). */
export default function OpsHome() {
  const qc = useQueryClient();
  const { data: s } = useSession();
  const out = useAction(signOut);
  const [confirm, setConfirm] = useState(false);
  return (
    <Screen name="ops" header={<TopBar back={false} actions={<Button label="Log out" variant="text" size="sm" icon="logout" onPress={() => setConfirm(true)} />} />}>
      <Logo size={24} />
      <Text role="headlineSmall">Threadline Ops</Text>
      <Badge label={`Signed in as ${s?.user.appRole ?? ''}`} icon="admin_panel_settings" tone="primary" />
      <BuildingNext
        title="Operations dashboard"
        phase="Phase 5"
        items={['Maker verification queue: documents, unit visit or video check', 'Order monitor by status and whose turn', 'Managed orders: PM assignment through close (12 steps)', 'Disputes with traceable decisions and ledger adjustments', 'Payouts, reports, business settings editor and audit log']}
      />
      <ConfirmDialog visible={confirm} title="Log out?" body="You can log back in with your phone number." confirmLabel="Log out" cancelLabel="Stay" onCancel={() => setConfirm(false)}
        onConfirm={() => out.mutate(undefined, { onSuccess: async () => { setConfirm(false); resetAfterSignOut(qc); router.replace('/welcome'); } })} />
    </Screen>
  );
}
