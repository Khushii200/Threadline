import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { chooseRole, signOut } from '@/data/api/auth';
import { errorMessage, useAction, useSession } from '@/data/hooks';
import type { ProfileKind } from '@/domain/types';
import { Button, Notice, RadioRow, Screen, Text, TextField, TopBar } from '@/ui';

/** Role selection: decides the onboarding and the whole tab bar that follows. */
export default function Role() {
  const qc = useQueryClient();
  const { data: session } = useSession();
  const { as } = useLocalSearchParams<{ as?: string }>();
  const [kind, setKind] = useState<ProfileKind | undefined>(as === 'designer' || as === 'maker' ? as : undefined);
  const [name, setName] = useState(session?.user.fullName ?? '');
  const [error, setError] = useState<string>();
  const choose = useAction(({ k, n }: { k: ProfileKind; n: string }) => chooseRole(k, n));
  const out = useAction(signOut);

  const submit = () => {
    if (!kind) return setError('Choose how you are joining.');
    choose.mutate({ k: kind, n: name }, {
      onSuccess: async () => { await qc.invalidateQueries(); router.replace('/'); },
      onError: (e) => setError(errorMessage(e)),
    });
  };

  return (
    <Screen
      name="role"
      header={<TopBar back onBack={() => out.mutate(undefined, { onSuccess: () => qc.invalidateQueries() })} />}
      footer={<Button label="Continue" size="lg" commits loading={choose.isPending} onPress={submit} />}
    >
      <Text role="headlineSmall" accessibilityRole="header">{as ? 'What should we call you?' : 'How are you joining?'}</Text>
      <Text role="bodyMedium" color="onSurfaceVariant">{as ? 'Your name goes on your profile and on any vouches. Check you are joining as the right side, then continue.' : 'You can add the other kind of profile later from your account. One login, one phone number.'}</Text>
      <TextField label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" placeholder="As it should appear on vouches" helper="Vouches carry real names." />
      <RadioRow icon="checkroom" label="Designer" helper="I want things made: find makers, send briefs, compare quotes, track orders." selected={kind === 'designer'} onPress={() => { setKind('designer'); setError(undefined); }} />
      <RadioRow icon="factory" label="Maker or production partner" helper="I make things: get requests that fit my craft, quote, and get paid in stages." selected={kind === 'maker'} onPress={() => { setKind('maker'); setError(undefined); }} />
      {error ? <Notice tone="error" icon="error">{error}</Notice> : null}
    </Screen>
  );
}
