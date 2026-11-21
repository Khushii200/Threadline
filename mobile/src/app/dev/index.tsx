import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { demoSignIn, listDemoAccounts } from '@/data/api/auth';
import { read } from '@/data/api/core';
import { backendMode, DEV_OTP } from '@/data/backend';
import { errorMessage, resetAfterSignOut, useAction, useSession } from '@/data/hooks';
import { resetDb } from '@/data/local/store';
import { settingStatus, type BusinessSettings } from '@/domain/settings';
import { Badge, Card, ConfirmDialog, Divider, KeyValue, ListRow, Notice, Screen, SectionHeader, Text, TopBar, useToast } from '@/ui';

/** Developer menu (local mode only): switch demo people, open the gallery, inspect settings, reset data. */
export default function Dev() {
  const qc = useQueryClient();
  const toast = useToast();
  const { data: session } = useSession();
  const accounts = useQuery({ queryKey: ['dev', 'accounts'], queryFn: listDemoAccounts });
  const settings = useQuery({ queryKey: ['dev', 'settings'], queryFn: () => read((d) => d.settings) });
  const signIn = useAction(demoSignIn);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  return (
    <Screen name="dev" header={<TopBar title="Developer menu" subtitle={`Backend: ${backendMode}`} />}>
      <Notice tone="test" title="Local development backend">
        {`Data lives on this device and survives restarts. Test OTP is ${DEV_OTP}. Payments are simulated: no real money moves anywhere.`}
      </Notice>

      <SectionHeader title="Sign in as a demo person" subtitle="Fictional, seeded accounts. Each lands on its own role." />
      <Card padded={false}>
        {(accounts.data ?? []).map((a, i) => (
          <View key={a.id} style={{ paddingHorizontal: 16 }}>
            {i ? <Divider /> : null}
            <ListRow
              icon={a.role === 'maker' ? 'storefront' : a.role === 'designer' ? 'checkroom' : 'admin_panel_settings'}
              title={a.name}
              subtitle={`${a.role} · ${a.phone}`}
              trailing={session?.user.id === a.id ? <Badge label="Signed in" icon="check" tone="primary" /> : undefined}
              onPress={() => signIn.mutate(a.id, { onSuccess: async () => { await qc.invalidateQueries(); toast.show(`Signed in as ${a.name}`); router.replace('/'); }, onError: (e) => toast.show(errorMessage(e), { kind: 'error' }) })}
            />
          </View>
        ))}
      </Card>

      <SectionHeader title="Tools" />
      <ListRow icon="palette" title="Component gallery" subtitle="Every component, in light and dark" onPress={() => router.push('/dev/gallery')} />
      <Divider />
      <ListRow icon="restart_alt" title="Reset demo data" subtitle="Wipes local data and reseeds the demo" danger onPress={() => setConfirmReset(true)} />

      <SectionHeader title="Business settings" subtitle="Provisional values are configurable; Ops edits them in Phase 5." />
      <Card>
        {settings.data
          ? (Object.keys(settingStatus) as (keyof BusinessSettings)[]).map((k) => {
              const v = settings.data[k];
              const st = settingStatus[k]!;
              return (
                <View key={k} style={{ gap: 2, paddingVertical: 4 }}>
                  <KeyValue k={k} v={v === null ? 'Not set' : typeof v === 'object' ? JSON.stringify(v) : String(v)} mono />
                  <Text role="bodySmall" color="onSurfaceVariant">{st.status.toUpperCase()} · {st.note}</Text>
                </View>
              );
            })
          : null}
      </Card>

      <ConfirmDialog
        visible={confirmReset}
        title="Reset all demo data?"
        body="Everything created on this device (briefs, quotes, orders, messages) is deleted and the demo seed is restored. This cannot be undone."
        confirmLabel="Reset data"
        destructive
        loading={resetting}
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          setResetting(true);
          await resetDb();
          resetAfterSignOut(qc);
          setResetting(false);
          setConfirmReset(false);
          toast.show('Demo data restored');
          router.replace('/');
        }}
      />
    </Screen>
  );
}
