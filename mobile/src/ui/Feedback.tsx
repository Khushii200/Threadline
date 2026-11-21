import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, useDuration } from '@/theme/ThemeProvider';
import { layout, palettes, radius } from '@/theme/tokens';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Mascot, type Pose } from './Mascot';
import { Text } from './Text';

// ── Toast / snackbar ────────────────────────────────────────────────────────
type ToastKind = 'success' | 'error' | 'info';
type ToastMsg = { id: number; text: string; kind: ToastKind; action?: { label: string; onPress: () => void } };
const ToastCtx = createContext<{ show: (text: string, opts?: { kind?: ToastKind; action?: ToastMsg['action'] }) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((text: string, opts?: { kind?: ToastKind; action?: ToastMsg['action'] }) => {
    if (timer.current) clearTimeout(timer.current);
    setMsg({ id: Date.now(), text, kind: opts?.kind ?? 'success', action: opts?.action });
    timer.current = setTimeout(() => setMsg(null), opts?.action ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={{ show }}>
      {children}
      {msg ? <ToastView key={msg.id} msg={msg} onDismiss={() => setMsg(null)} /> : null}
    </ToastCtx.Provider>
  );
}

function ToastView({ msg, onDismiss }: { msg: ToastMsg; onDismiss: () => void }) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const op = useRef(new Animated.Value(0)).current;
  // Toast sits on inverse-surface, so the error glyph uses the opposite mode's error tone.
  const errorOnInverse = scheme === 'dark' ? palettes.error[40] : palettes.error[80];
  const dur = useDuration(200);
  useEffect(() => { Animated.timing(op, { toValue: 1, duration: dur, useNativeDriver: true }).start(); }, [op, dur]);
  const icon: IconName = msg.kind === 'error' ? 'error' : msg.kind === 'info' ? 'info' : 'check_circle';
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 88, opacity: op, transform: [{ translateY: op.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }], alignItems: 'center' }}
    >
      <View style={{ width: '100%', maxWidth: layout.maxContentWidth, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: colors.inverseSurface }}>
        <Icon name={icon} filled tint={msg.kind === 'error' ? errorOnInverse : colors.inversePrimary} />
        <Text role="bodyMedium" style={{ flex: 1, color: colors.inverseOnSurface }}>{msg.text}</Text>
        {msg.action ? (
          <Pressable accessibilityRole="button" onPress={() => { msg.action!.onPress(); onDismiss(); }} hitSlop={12}>
            <Text role="labelLarge" style={{ color: colors.inversePrimary }}>{msg.action.label}</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onDismiss} hitSlop={12}>
            <Icon name="close" size={20} tint={colors.inverseOnSurface} />
          </Pressable>
        )}
      </View>
    </Animated.View>
  );
}

export function useToast() {
  const c = useContext(ToastCtx);
  if (!c) throw new Error('useToast must be inside ToastProvider');
  return c;
}

// ── Bottom sheet ────────────────────────────────────────────────────────────
export function BottomSheet({ visible, onClose, title, children, footer }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: colors.scrim }} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: layout.maxContentWidth + 32, maxHeight: height * 0.88, backgroundColor: colors.surfaceContainerLow, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: Math.max(insets.bottom, 16) }}>
          <View style={{ alignItems: 'center', paddingTop: 10 }}>
            <View style={{ width: 32, height: 4, borderRadius: 2, backgroundColor: colors.outline }} />
          </View>
          {title ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 }}>
              <Text role="titleMedium" style={{ flex: 1 }} accessibilityRole="header">{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12} style={{ padding: 8 }}>
                <Icon name="close" />
              </Pressable>
            </View>
          ) : null}
          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {footer ? <View style={{ paddingHorizontal: 16, gap: 8 }}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

// ── Confirm dialog ──────────────────────────────────────────────────────────
export function ConfirmDialog({ visible, title, body, confirmLabel, cancelLabel = 'Keep it', destructive, onConfirm, onCancel, loading }: {
  visible: boolean; title: string; body: string; confirmLabel: string; cancelLabel?: string; destructive?: boolean; onConfirm: () => void; onCancel: () => void; loading?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View accessibilityRole="alert" style={{ width: '100%', maxWidth: 420, backgroundColor: colors.surfaceContainerHigh, borderRadius: radius.xl, padding: 24, gap: 16 }}>
          {destructive ? <Icon name="warning" color="error" filled /> : null}
          <Text role="headlineSmall">{title}</Text>
          <Text role="bodyMedium" color="onSurfaceVariant">{body}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
            <Button label={cancelLabel} variant="text" onPress={onCancel} />
            <Button label={confirmLabel} variant={destructive ? 'danger' : 'filled'} onPress={onConfirm} loading={loading} commits />
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── States: empty, error, loading ───────────────────────────────────────────
/** Empty state: peacock (Swatches/Main pose), what will appear here, and one way forward. */
export function EmptyState({ title, body, pose = 'swatches', action, onAction, secondary, onSecondary, compact }: {
  title: string; body: string; pose?: Pose | null; action?: string; onAction?: () => void; secondary?: string; onSecondary?: () => void; compact?: boolean;
}) {
  return (
    <View style={{ alignItems: 'center', gap: 12, paddingVertical: compact ? 16 : 32, paddingHorizontal: 8 }}>
      {pose ? <Mascot pose={pose} height={compact ? 96 : 140} /> : null}
      <Text role="titleLarge" align="center">{title}</Text>
      <Text role="bodyMedium" color="onSurfaceVariant" align="center" style={{ maxWidth: 360 }}>{body}</Text>
      {action ? <Button label={action} variant="tonal" onPress={onAction} /> : null}
      {secondary ? <Button label={secondary} variant="text" size="sm" onPress={onSecondary} /> : null}
    </View>
  );
}

/** Errors get words, not a sad peacock. Says what happened, that data is safe, and how to fix it. */
export function ErrorState({ title = 'We could not load this', body, onRetry, offline }: { title?: string; body?: string; onRetry?: () => void; offline?: boolean }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="alert" style={{ gap: 12, padding: 16, borderRadius: radius.lg, backgroundColor: colors.errorContainer }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Icon name={offline ? 'cloud_off' : 'error'} color="onErrorContainer" filled={!offline} />
        <Text role="titleSmall" color="onErrorContainer" style={{ flex: 1 }}>{offline ? 'You are offline' : title}</Text>
      </View>
      <Text role="bodyMedium" color="onErrorContainer">{offline ? 'Your data is safe. Showing what was saved last; we will refresh when you are back online.' : body ?? 'Your data is safe. This is on our side.'}</Text>
      {onRetry ? <Button label="Try again" icon="refresh" variant="outlined" size="sm" onPress={onRetry} /> : null}
    </View>
  );
}

/** Skeleton blocks: the layout holds its shape so nothing jumps when data arrives. */
export function Skeleton({ height = 16, width = '100%', radius: r = radius.sm }: { height?: number; width?: number | `${number}%`; radius?: number }) {
  const { colors, reduceMotion } = useTheme();
  const op = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.sequence([Animated.timing(op, { toValue: 1, duration: 280, useNativeDriver: true }), Animated.timing(op, { toValue: 0.5, duration: 280, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [op, reduceMotion]);
  return <Animated.View accessibilityLabel="Loading" style={{ height, width, borderRadius: r, backgroundColor: colors.surfaceContainerHighest, opacity: op }} />;
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ padding: 16, borderRadius: radius.lg, backgroundColor: colors.surfaceContainerLow, gap: 10 }}>
      <Skeleton height={20} width="60%" />
      {Array.from({ length: lines - 1 }).map((_, i) => <Skeleton key={i} height={14} width={i % 2 ? '80%' : '95%'} />)}
    </View>
  );
}

/** Inline notice with glyph + words. Tone never relies on colour alone. */
export function Notice({ icon = 'info', tone = 'info', title, children, action, onAction }: { icon?: IconName; tone?: 'info' | 'success' | 'warning' | 'error' | 'test'; title?: string; children?: React.ReactNode; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  const bg = { info: colors.surfaceContainerHigh, success: colors.secondaryContainer, warning: colors.surfaceContainerHighest, error: colors.errorContainer, test: colors.primaryContainer }[tone];
  const fg = { info: 'onSurface', success: 'onSecondaryContainer', warning: 'onSurface', error: 'onErrorContainer', test: 'onPrimaryContainer' }[tone] as 'onSurface';
  return (
    <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: bg, alignItems: 'flex-start' }}>
      <Icon name={tone === 'test' ? 'construction' : icon} color={tone === 'warning' ? 'tertiary' : fg} filled={tone !== 'test' && tone !== 'info'} size={20} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <Text role="titleSmall" color={fg}>{title}</Text> : null}
        {typeof children === 'string' ? <Text role="bodySmall" color={fg}>{children}</Text> : children}
        {action ? (
          <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8} style={{ marginTop: 4 }}>
            <Text role="labelLarge" color={fg} style={{ textDecorationLine: 'underline' }}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
