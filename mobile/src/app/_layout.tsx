import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text as RNText, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { backendMode } from '@/data/backend';
import { queryClient, useSession, useStoreSync } from '@/data/hooks';
import { fontAssets } from '@/theme/fonts';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { DemoRibbon, Mascot, ToastProvider } from '@/ui';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded, fontError]);
  // On the web there is no native splash screen: show a loading screen instead of a blank page,
  // and if the brand fonts are slow (first visit on a slow connection) carry on without waiting.
  const [fontWaitOver, setFontWaitOver] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const t = setTimeout(() => setFontWaitOver(true), 2500);
    return () => clearTimeout(t);
  }, []);
  if (!fontsLoaded && !fontError && !fontWaitOver) {
    if (Platform.OS !== 'web') return null;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, backgroundColor: '#FEF6EE' }}>
        <RNText style={{ fontSize: 28, fontWeight: '700', color: '#1A3C7B' }}>Threadline</RNText>
        <ActivityIndicator color="#1A3C7B" />
        <RNText style={{ fontSize: 14, color: '#4A5568' }}>Loading…</RNText>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <ToastProvider>
              <Shell />
            </ToastProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Below the demo ribbon, screens should not add the top inset again. */
function BelowRibbon({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  if (backendMode !== 'local') return <>{children}</>;
  return <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>{children}</SafeAreaInsetsContext.Provider>;
}

function Shell() {
  useStoreSync();
  const { colors, scheme } = useTheme();
  const { data: session, isLoading } = useSession();
  const signedIn = !!session;
  const kind = session?.activeKind;
  const needsRole = signedIn && !kind && !session?.isOps;
  // Makers use Threadline on WhatsApp. Someone who signed up from the maker door goes straight
  // to the chat, where the assistant sets up their page.
  const whatsapp = kind === 'maker' || (needsRole && session?.user.joinIntent === 'maker');

  // Route guards must not run before we know who is signed in, or every deep link / refresh
  // would be redirected while the session is still loading.
  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: colors.surface }}>
        <Mascot pose="main" height={160} label="Opening Threadline" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <StatusBar style={scheme === 'dark' || backendMode === 'local' ? 'light' : 'dark'} />
      <DemoRibbon />
      <BelowRibbon>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface }, animation: 'fade', animationDuration: 200 }}>
          <Stack.Screen name="index" />
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="welcome" />
            <Stack.Screen name="login" />
            <Stack.Screen name="otp" />
          </Stack.Protected>
          <Stack.Protected guard={needsRole && !whatsapp}>
            <Stack.Screen name="role" />
          </Stack.Protected>
          <Stack.Protected guard={kind === 'designer'}>
            <Stack.Screen name="(designer)" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="vouch" />
            <Stack.Screen name="maker/[id]" />
            <Stack.Screen name="material/[id]" />
            <Stack.Screen name="circle/[id]" />
            <Stack.Screen name="guide/[slug]" />
            <Stack.Screen name="brief/new" />
            <Stack.Screen name="brief/[id]" />
            <Stack.Screen name="shortlist/[id]" />
            <Stack.Screen name="pay/[quoteId]" />
            <Stack.Screen name="inspect/[id]" />
            <Stack.Screen name="reorder/[orderId]" />
          </Stack.Protected>
          <Stack.Protected guard={whatsapp}>
            <Stack.Screen name="wa" />
          </Stack.Protected>
          <Stack.Protected guard={!!session?.isOps}>
            <Stack.Screen name="ops" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="account" />
            <Stack.Screen name="chat/[id]" />
            <Stack.Screen name="order/[id]" />
          </Stack.Protected>
          <Stack.Screen name="dev" />
          <Stack.Screen name="m/[slug]" />
        </Stack>
      </BelowRibbon>
    </View>
  );
}
