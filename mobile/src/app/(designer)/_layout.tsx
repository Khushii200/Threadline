import React from 'react';
import { Tabs } from 'expo-router';
import { makeTabBar, type TabSpec } from '@/ui';

/** Designer mode: Home · Discover · Make · Circles · My Book (IA 03/04). */
const designerTabs: TabSpec[] = [
  { name: 'home', label: 'Home', icon: 'home' },
  { name: 'discover', label: 'Discover', icon: 'explore' },
  { name: 'make', label: 'Make', icon: 'construction' },
  { name: 'circles', label: 'Circles', icon: 'groups' },
  { name: 'book', label: 'My Book', icon: 'menu_book' },
];

const TabBar = makeTabBar(designerTabs, 'designer');

export default function DesignerLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <TabBar {...p} />}>
      {designerTabs.map((t) => <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />)}
    </Tabs>
  );
}
