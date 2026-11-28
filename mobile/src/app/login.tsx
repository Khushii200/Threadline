import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { demoSignIn, phoneSchema, requestOtp } from '@/data/api/auth';
import { backendMode } from '@/data/backend';
import { errorMessage, useAction } from '@/data/hooks';
import { Button, Notice, Screen, Text, TextField, TopBar, useToast } from '@/ui';

/** Log in or sign up — one door. Phone OTP; Google only when configured. */
const COPY = {
  designer: { title: 'Log in or sign up as a designer', helper: 'Your designer profile opens after the code.' },
  maker: { title: 'Makers use Threadline on WhatsApp', helper: 'Enter your WhatsApp number. After the code, the Threadline chat opens.' },
  ops: { title: 'Threadline team login', helper: 'For the Threadline operations team.' },
} as const;

const DEMOS = {
  designer: [
    { id: 'u_naina', who: 'Naina', label: 'Naina · designer, first order' },
    { id: 'u_meher', who: 'Meher', label: 'Meher · designer, repeat customer' },
  ],
  maker: [
    { id: 'u_imran', who: 'Imran', label: 'Imran Prints · WhatsApp chat' },
    { id: 'u_farida', who: 'Farida', label: 'Chhipa Block Studio · WhatsApp chat' },
  ],
  ops: [{ id: 'u_ops', who: 'Ops', label: 'Threadline Ops · admin' }],
} as const;

export default function Login() {
  const params = useLocalSearchParams<{ as?: string }>();
  const as = params.as === 'maker' || params.as === 'ops' ? params.as : 'designer';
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
      onSuccess: (r) => router.push({ pathname: '/otp', params: { phone: r.phone, as } }),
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
      <Text role="headlineSmall" accessibilityRole="header">{COPY[as].title}</Text>
      <Text role="bodyMedium" color="onSurfaceVariant">New or returning, it is the same step. We send a one-time code by SMS. No password to remember.</Text>
      <TextField
        label={as === 'maker' ? 'WhatsApp number' : 'Mobile number'}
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
        helper={COPY[as].helper}
        maxLength={14}
      />
      {/* Google sign-in is added with the Supabase adapter (expo-auth-session + Supabase OAuth).
          It stays hidden until it actually works, rather than showing a button that does nothing. */}

      {backendMode === 'local' ? (
        <View style={{ gap: 12, marginTop: 8 }}>
          <Notice tone="test" title="Demo accounts (local development)">
            Seeded, fictional people. Use them to try the app without an SMS. Real sign-ups use the phone field above.
          </Notice>
          <View style={{ gap: 8 }}>
            {DEMOS[as].map((d) => (
              <Button key={d.id} label={d.label} variant="tonal" icon={as === 'maker' ? 'storefront' : as === 'ops' ? 'admin_panel_settings' : 'person'} fullWidth onPress={() => demoAs(d.id, d.who)} disabled={demo.isPending} />
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
