import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { getSession, markMakerSignup, OTP_RESEND_SECONDS, OTP_TTL_MIN, requestOtp, switchProfile, verifyOtp } from '@/data/api/auth';
import { backendMode, DEV_OTP } from '@/data/backend';
import { errorMessage, useAction } from '@/data/hooks';
import { Button, Notice, OtpInput, Screen, Text, TopBar, useToast } from '@/ui';

export default function Otp() {
  const { phone = '', as } = useLocalSearchParams<{ phone: string; as?: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [wait, setWait] = useState(OTP_RESEND_SECONDS);
  const verify = useAction(verifyOtp);
  const resend = useAction(requestOtp);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = (c = code) => {
    if (c.length !== 6) return setError('Enter the 6-digit code.');
    verify.mutate(c, {
      onSuccess: async ({ isNew }) => {
        const notice = await openChosenSide(as);
        await qc.invalidateQueries();
        toast.show(notice ?? (isNew ? 'Phone verified. Welcome to Threadline.' : 'Welcome back.'));
        if (notice === undefined && as === 'designer') {
          const s = await getSession();
          if (s && !s.activeKind && !s.isOps) return router.replace({ pathname: '/role', params: { as } });
        }
        router.replace('/');
      },
      onError: (e) => { setError(errorMessage(e)); setCode(''); },
    });
  };

  const masked = phone.replace(/^(\+91)(\d{2})\d{5}(\d{3})$/, '$1 $2••• ••$3');

  return (
    <Screen name="otp" header={<TopBar />} footer={<Button label="Continue" size="lg" commits loading={verify.isPending} disabled={code.length !== 6} onPress={() => submit()} />}>
      <Text role="headlineSmall" accessibilityRole="header">Enter the code</Text>
      <Text role="bodyMedium" color="onSurfaceVariant">
        Sent to <Text role="monoMedium">{masked}</Text>. Codes last {OTP_TTL_MIN} minutes.
      </Text>
      {backendMode === 'local' ? (
        <Notice tone="test" title={`Test code: ${DEV_OTP}`}>Local development. No SMS is sent; this code works for any number.</Notice>
      ) : null}
      <OtpInput value={code} onChange={(v) => { setCode(v); setError(undefined); if (v.length === 6) submit(v); }} error={!!error} autoFocus />
      {error ? <Text role="bodySmall" color="error" accessibilityLiveRegion="polite">{error}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        {wait > 0 ? (
          <Text role="bodyMedium" color="onSurfaceVariant">Resend code in {wait}s</Text>
        ) : (
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => resend.mutate(phone, { onSuccess: () => { setWait(OTP_RESEND_SECONDS); setError(undefined); toast.show('New code sent.'); }, onError: (e) => setError(errorMessage(e)) })}
          >
            <Text role="labelLarge" color="primary" style={{ textDecorationLine: 'underline' }}>Resend code</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.back()}>
          <Text role="labelLarge" color="primary" style={{ textDecorationLine: 'underline' }}>Change number</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

/**
 * Opens the side of Threadline the person picked on the welcome screen. Returns a message when
 * the account cannot open that side as it is (the caller shows it instead of the welcome toast).
 */
async function openChosenSide(as?: string): Promise<string | undefined> {
  const s = await getSession();
  if (!s) return undefined;
  if (as === 'ops') return s.isOps ? undefined : 'This number is not on the Threadline team. Opening your own account.';
  if (as !== 'designer' && as !== 'maker') return undefined;
  if (s.activeKind === as) return undefined;
  const own = as === 'designer' ? s.designers[0] : s.makers[0];
  if (own) { await switchProfile(own.id); return undefined; }
  if (!s.designers.length && !s.makers.length) {
    // Brand new. Makers go straight to the WhatsApp chat; designers get the role step for their name.
    if (as === 'maker') await markMakerSignup();
    return undefined;
  }
  const other = as === 'designer' ? 'maker' : 'designer';
  return `This number has a ${other} profile, so we opened that. You can add a ${as} profile from Account.`;
}
