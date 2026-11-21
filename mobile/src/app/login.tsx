import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { demoSignIn, phoneSchema, requestOtp } from '@/data/api/auth';
import { backendMode } from '@/data/backend';
import { errorMessage, useAction } from '@/data/hooks';
import { Button, Notice, Screen, Text, TextField, TopBar, useToast } from '@/ui';

/** Log in or sign up — one door. Phone OTP; Google only when configured. */
export default function Login() {
  const toast = useToast();
  const qc = useQueryClient();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string>();
  const send = useAction(requestOtp);
  const demo = useAction(demoSignIn);

  const submit = () => {
    const parsed = phoneSchema.safeParse(phone);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    send.mutate(phone, {
      onSuccess: (r) => router.push({ pathname: '/otp', params: { phone: r.phone } }),
      onError: (e) => setError(errorMessage(e)),
    });
  };

  const demoAs = (id: string, who: string) =>
    demo.mutate(id, {
      onSuccess: async () => { await qc.invalidateQueries(); toast.show(`Signed in as ${who} (demo)`); router.replace('/'); },
      onError: (e) => toast.show(errorMessage(e), { kind: 'error' }),
    });

  return (
    <Screen name="login" header={<TopBar />} footer={<Button label="Send code" size="lg" commits loading={send.isPending} onPress={submit} />}>
      <Text role="headlineSmall" accessibilityRole="header">Log in or sign up</Text>
      <Text role="bodyMedium" color="onSurfaceVariant">New or returning, it is the same step. We send a one-time code by SMS. No password to remember.</Text>
      <TextField
        label="Mobile number"
        prefix="+91"
        mono
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        placeholder="98000 00001"
        value={phone}
        onChangeText={(t) => { setPhone(t); setError(undefined); }}
        onSubmitEditing={submit}
        error={error}
        helper="Designers and makers use the same login."
        maxLength={14}
      />
      {/* Google sign-in is added with the Supabase adapter (expo-auth-session + Supabase OAuth).
          It stays hidden until it actually works, rather than showing a button that does nothing. */}

      {backendMode === 'local' ? (
        <View style={{ gap: 12, marginTop: 8 }}>
          <Notice tone="test" title="Demo accounts (local development)">
            Seeded, fictional people. Use them to try each role without an SMS. Real sign-ups use the phone field above.
          </Notice>
          <View style={{ gap: 8 }}>
            <Button label="Naina · designer, first order" variant="tonal" icon="person" fullWidth onPress={() => demoAs('u_naina', 'Naina')} disabled={demo.isPending} />
            <Button label="Meher · designer, repeat customer" variant="tonal" icon="person" fullWidth onPress={() => demoAs('u_meher', 'Meher')} disabled={demo.isPending} />
            <Button label="Imran Prints · maker" variant="tonal" icon="storefront" fullWidth onPress={() => demoAs('u_imran', 'Imran')} disabled={demo.isPending} />
            <Button label="Threadline Ops · admin" variant="outlined" icon="admin_panel_settings" fullWidth onPress={() => demoAs('u_ops', 'Ops')} disabled={demo.isPending} />
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
