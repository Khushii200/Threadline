import React from 'react';
import { Tabs } from 'expo-router';
import { makeTabBar, type TabSpec } from '@/ui';

/**
 * Maker mode: Home · Requests · Orders · Payments · Profile.
 * Decision D1 (approved defaults): Payments is a tab because getting paid is a primary job;
 * Growth (stats, posts, share, promotion) lives inside Profile.
 */
const makerTabs: TabSpec[] = [
  { name: 'home', label: 'Home', icon: 'home' },
  { name: 'requests', label: 'Requests', icon: 'inbox' },
  { name: 'orders', label: 'Orders', icon: 'package_2' },
  { name: 'payments', label: 'Payments', icon: 'payments' },
  { name: 'profile', label: 'Profile', icon: 'storefront' },
];

const TabBar = makeTabBar(makerTabs, 'maker');

export default function MakerLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <TabBar {...p} />}>
      {makerTabs.map((t) => <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />)}
    </Tabs>
  );
}
