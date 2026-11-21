import { Stack } from 'expo-router';
import React from 'react';

export default function DevLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', animationDuration: 280 }} />;
}
