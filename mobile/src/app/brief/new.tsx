import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { BriefBuilder } from '@/features/brief/BriefBuilder';

export default function NewBrief() {
  const { makerId } = useLocalSearchParams<{ makerId?: string }>();
  return <BriefBuilder requestedMakerId={makerId} />;
}
