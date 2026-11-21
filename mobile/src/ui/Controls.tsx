import React, { forwardRef, useRef, useState } from 'react';
import { Pressable, Switch as RNSwitch, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, typeScale } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/** Outlined text field: radius 8, height 56. Label stays visible; helper explains the rule; errors name the fix. */
type InputRef = React.ComponentRef<typeof TextInput>;

export const TextField = forwardRef<InputRef, TextInputProps & {
  label: string; helper?: string; error?: string; prefix?: string; suffix?: string; leadingIcon?: IconName; mono?: boolean; containerStyle?: ViewStyle; optional?: boolean;
}>(function TextField({ label, helper, error, prefix, suffix, leadingIcon, mono, containerStyle, optional, multiline, editable = true, ...rest }, ref) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const border = error ? colors.error : focused ? colors.primary : colors.outline;
  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      <Text role="labelLarge" color="onSurface">
        {label}
        {optional ? <Text role="bodySmall" color="onSurfaceVariant">{'  '}Optional</Text> : null}
      </Text>
      <View
        style={{
          minHeight: multiline ? 96 : 56, borderRadius: radius.sm, borderWidth: focused || error ? 2 : 1, borderColor: border,
          backgroundColor: editable ? colors.surfaceContainerLowest : colors.surfaceContainer, flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', paddingHorizontal: focused || error ? 13 : 14, gap: 8,
        }}
      >
        {leadingIcon ? <Icon name={leadingIcon} color="onSurfaceVariant" size={20} /> : null}
        {prefix ? <Text role={mono ? 'monoMedium' : 'bodyLarge'} color="onSurfaceVariant">{prefix}</Text> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? helper}
          placeholderTextColor={colors.outline}
          editable={editable}
          multiline={multiline}
          onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
          style={{
            flex: 1, color: colors.onSurface, paddingVertical: multiline ? 14 : 0, minHeight: multiline ? 92 : 52,
            ...(mono ? { fontFamily: fonts.mono, fontSize: 16 } : { fontFamily: typeScale.bodyLarge.fontFamily, fontSize: 16 }),
            textAlignVertical: multiline ? 'top' : 'center',
            outlineWidth: 0, // web: the field border already shows focus
          }}
          {...rest}
        />
        {suffix ? <Text role={mono ? 'monoMedium' : 'bodyMedium'} color="onSurfaceVariant">{suffix}</Text> : null}
      </View>
      {error ? (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }} accessibilityLiveRegion="polite">
          <Icon name="error" size={16} color="error" filled />
          <Text role="bodySmall" color="error" style={{ flex: 1 }}>{error}</Text>
        </View>
      ) : helper ? (
        <Text role="bodySmall" color="onSurfaceVariant">{helper}</Text>
      ) : null}
    </View>
  );
});

/** Six boxes, one hidden input — works with SMS autofill (one-time-code) on iOS and Android. */
export function OtpInput({ value, onChange, error, autoFocus }: { value: string; onChange: (v: string) => void; error?: boolean; autoFocus?: boolean }) {
  const { colors } = useTheme();
  const ref = useRef<InputRef>(null);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable onPress={() => ref.current?.focus()} accessibilityRole="none" style={{ flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
      {Array.from({ length: 6 }).map((_, i) => {
        const active = focused && i === Math.min(value.length, 5);
        return (
          <View key={i} style={{ flex: 1, maxWidth: 52, height: 56, borderRadius: radius.sm, borderWidth: active || error ? 2 : 1, borderColor: error ? colors.error : active ? colors.primary : colors.outline, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceContainerLowest }}>
            <Text role="monoLarge" style={{ fontSize: 22, lineHeight: 28 }}>{value[i] ?? ''}</Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus={autoFocus}
        maxLength={6}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel="6-digit code"
        style={{ position: 'absolute', inset: 0, opacity: 0.01 } as never}
      />
    </Pressable>
  );
}

/** Full pill, 56 tall. Says what it searches; offline state says why. */
export function SearchBar({ value, onChangeText, placeholder, offline, onSubmit, autoFocus }: { value: string; onChangeText: (s: string) => void; placeholder: string; offline?: boolean; onSubmit?: () => void; autoFocus?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ height: 56, borderRadius: radius.full, backgroundColor: colors.surfaceContainerHigh, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10 }}>
      <Icon name={offline ? 'cloud_off' : 'search'} color="onSurfaceVariant" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        editable={!offline}
        placeholder={offline ? 'Search unavailable offline' : placeholder}
        placeholderTextColor={colors.onSurfaceVariant}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        autoFocus={autoFocus}
        accessibilityLabel={placeholder}
        style={{ flex: 1, fontFamily: fonts.sans, fontSize: 16, color: colors.onSurface, height: 52, outlineWidth: 0 }}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChangeText('')} hitSlop={12}>
          <Icon name="close" color="onSurfaceVariant" />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Filter chip: height 32, radius 8. Selected shows a check, so state never relies on colour. */
export function Chip({ label, selected, onPress, icon, disabled, count }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName; disabled?: boolean; count?: number }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!selected, disabled }}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={{ top: 8, bottom: 8 }}
      style={({ pressed }) => ({
        height: 32, paddingHorizontal: 12, borderRadius: radius.sm, flexDirection: 'row', alignItems: 'center', gap: 6,
        backgroundColor: selected ? colors.secondaryContainer : pressed ? colors.surfaceContainerHigh : 'transparent',
        borderWidth: selected ? 0 : 1, borderColor: colors.outlineVariant, opacity: disabled ? 0.38 : 1,
      })}
    >
      {selected ? <Icon name="check" size={18} color="onSecondaryContainer" /> : icon ? <Icon name={icon} size={18} color="onSurfaceVariant" /> : null}
      <Text role="labelLarge" color={selected ? 'onSecondaryContainer' : 'onSurfaceVariant'}>{label}</Text>
      {count != null ? <Text role="labelMedium" color={selected ? 'onSecondaryContainer' : 'outline'}>{count}</Text> : null}
    </Pressable>
  );
}

export function ChipGroup<T extends string>({ options, value, onChange, multi = true }: { options: readonly T[] | { key: T; label: string }[]; value: T[]; onChange: (v: T[]) => void; multi?: boolean }) {
  const opts = (options as readonly (T | { key: T; label: string })[]).map((o) => (typeof o === 'string' ? { key: o, label: o } : o));
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {opts.map((o) => {
        const on = value.includes(o.key);
        return <Chip key={o.key} label={o.label} selected={on} onPress={() => onChange(multi ? (on ? value.filter((v) => v !== o.key) : [...value, o.key]) : [o.key])} />;
      })}
    </View>
  );
}

export function SwitchRow({ label, helper, value, onValueChange, disabled }: { label: string; helper?: string; value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value, disabled }} onPress={() => !disabled && onValueChange(!value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, opacity: disabled ? 0.38 : 1 }}>
      <View style={{ flex: 1 }}>
        <Text role="bodyLarge">{label}</Text>
        {helper ? <Text role="bodySmall" color="onSurfaceVariant">{helper}</Text> : null}
      </View>
      <RNSwitch value={value} onValueChange={onValueChange} disabled={disabled} trackColor={{ true: colors.primary, false: colors.surfaceContainerHighest }} thumbColor={value ? colors.onPrimary : colors.outline} />
    </Pressable>
  );
}

/** For switching views of the same thing. Three segments max; the selected one shows a check. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { colors } = useTheme();
  if (__DEV__ && options.length > 4) console.warn('[design-system] Segmented control: keep to three segments (four at most).');
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderRadius: radius.full, borderWidth: 1, borderColor: colors.outline, overflow: 'hidden', height: 40 }}>
      {options.map((o, i) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: on ? colors.secondaryContainer : 'transparent', borderLeftWidth: i ? 1 : 0, borderColor: colors.outline }}
          >
            {on ? <Icon name="check" size={16} color="onSecondaryContainer" /> : null}
            <Text role="labelLarge" color={on ? 'onSecondaryContainer' : 'onSurface'} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function RadioRow({ label, helper, selected, onPress, icon }: { label: string; helper?: string; selected: boolean; onPress: () => void; icon?: IconName }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: radius.md, borderWidth: selected ? 2 : 1, borderColor: selected ? colors.primary : colors.outlineVariant, backgroundColor: selected ? colors.primaryContainer : pressed ? colors.surfaceContainer : colors.surfaceContainerLowest })}
    >
      {icon ? <Icon name={icon} color={selected ? 'onPrimaryContainer' : 'onSurfaceVariant'} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text role="titleSmall" color={selected ? 'onPrimaryContainer' : 'onSurface'}>{label}</Text>
        {helper ? <Text role="bodySmall" color={selected ? 'onPrimaryContainer' : 'onSurfaceVariant'}>{helper}</Text> : null}
      </View>
      <Icon name={selected ? 'radio_button_checked' : 'radio_button_unchecked'} color={selected ? 'primary' : 'outline'} filled={selected} />
    </Pressable>
  );
}

export function CheckRow({ label, helper, checked, onPress }: { label: string; helper?: string; checked: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 48 }}>
      <Icon name={checked ? 'check_box' : 'check_box_outline_blank'} color={checked ? 'primary' : 'outline'} filled={checked} />
      <View style={{ flex: 1 }}>
        <Text role="bodyLarge">{label}</Text>
        {helper ? <Text role="bodySmall" color="onSurfaceVariant">{helper}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Stepper for quantities. */
export function Stepper({ value, onChange, min = 0, max = 100000, step = 1, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; label: string }) {
  const { colors } = useTheme();
  const btn = (icon: IconName, d: number, disabled: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${d > 0 ? 'Increase' : 'Decrease'} ${label}`} disabled={disabled} onPress={() => onChange(Math.min(max, Math.max(min, value + d)))}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.surfaceContainerHigh : colors.surfaceContainer, opacity: disabled ? 0.38 : 1 })}>
      <Icon name={icon} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityLabel={`${label}: ${value}`}>
      {btn('remove', -step, value <= min)}
      <Text role="monoLarge" style={{ minWidth: 48, textAlign: 'center' }}>{value}</Text>
      {btn('add', step, value >= max)}
    </View>
  );
}
