import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { signOut, switchProfile } from '@/data/api/auth';
import { backendMode } from '@/data/backend';
import { errorMessage, resetAfterSignOut, useAction, useSession } from '@/data/hooks';
import { useTheme, type SchemePref } from '@/theme/ThemeProvider';
import { Avatar, Badge, Card, ConfirmDialog, Divider, ListRow, Screen, SectionHeader, Segmented, Text, TopBar, useToast } from '@/ui';

export default function Account() {
  const qc = useQueryClient();
  const toast = useToast();
  const { pref, setPref } = useTheme();
  const { data: s } = useSession();
  const [confirmOut, setConfirmOut] = useState(false);
  const sw = useAction(switchProfile);
  const out = useAction(signOut);
  if (!s) return null;

  const doSwitch = (id: string, label: string) =>
    sw.mutate(id, {
      onSuccess: async () => { await qc.invalidateQueries(); toast.show(`Switched to ${label}`); router.replace('/'); },
      onError: (e) => toast.show(errorMessage(e), { kind: 'error' }),
    });

  const masked = s.user.phone.replace(/^(\+91)(\d{2})\d{5}(\d{3})$/, '$1 $2••• ••$3');

  return (
    <Screen name="account" header={<TopBar title="Account" />}>
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
        <Avatar name={s.user.fullName || 'You'} size={56} />
        <View style={{ flex: 1 }}>
          <Text role="titleLarge">{s.user.fullName || 'Your name'}</Text>
          <Text role="monoSmall" color="onSurfaceVariant">{masked} · one login</Text>
        </View>
      </View>

      <SectionHeader title="Profiles on this account" subtitle="One login, one phone number. Each profile has its own page, orders, messages and money." />
      <Card padded={false}>
        {s.designers.map((d) => (
          <View key={d.id} style={{ paddingHorizontal: 16 }}>
            <ListRow
              icon="checkroom"
              title={d.studioName ?? d.displayName}
              subtitle="Designer · navy bar · briefs, orders, My Book, Circles"
              trailing={s.user.activeProfileId === d.id ? <Badge label="Using now" icon="check" tone="primary" /> : undefined}
              onPress={s.user.activeProfileId === d.id ? undefined : () => doSwitch(d.id, 'designer mode')}
              chevron={s.user.activeProfileId !== d.id}
            />
          </View>
        ))}
        {s.makers.map((m) => (
          <View key={m.id} style={{ paddingHorizontal: 16 }}>
            <ListRow
              icon="storefront"
              title={m.businessName || 'Your maker page'}
              subtitle="Maker · teal bar · requests, orders, payments"
              trailing={s.user.activeProfileId === m.id ? <Badge label="Using now" icon="check" tone="secondary" /> : undefined}
              onPress={s.user.activeProfileId === m.id ? undefined : () => doSwitch(m.id, 'maker mode')}
              chevron={s.user.activeProfileId !== m.id}
            />
          </View>
        ))}
        {s.designers.length + s.makers.length > 1 ? (
          <Text role="bodySmall" color="onSurfaceVariant" style={{ padding: 16, paddingTop: 4 }}>You cannot quote on your own briefs, or vouch for your own maker page.</Text>
        ) : null}
      </Card>

      <SectionHeader title="Appearance" />
      <Segmented<SchemePref>
        value={pref}
        onChange={setPref}
        options={[{ key: 'system', label: 'System' }, { key: 'light', label: 'Light' }, { key: 'dark', label: 'Dark' }]}
      />

      <SectionHeader title="More" />
      <View>
        <ListRow icon="notifications" title="Notifications" onPress={() => router.push('/account/notifications')} />
        <Divider />
        {backendMode === 'local' ? (
          <>
            <ListRow icon="construction" title="Developer menu" subtitle="Demo accounts, component gallery, reset demo data" onPress={() => router.push('/dev')} />
            <Divider />
          </>
        ) : null}
        <ListRow icon="logout" title="Log out" danger onPress={() => setConfirmOut(true)} chevron={false} />
      </View>

      <ConfirmDialog
        visible={confirmOut}
        title="Log out?"
        body="Your briefs, orders and saved makers stay on your account. Log back in with your phone number."
        confirmLabel="Log out"
        cancelLabel="Stay"
        destructive
        loading={out.isPending}
        onCancel={() => setConfirmOut(false)}
        onConfirm={() => out.mutate(undefined, { onSuccess: async () => { setConfirmOut(false); resetAfterSignOut(qc); router.replace('/welcome'); } })}
      />
    </Screen>
  );
}
