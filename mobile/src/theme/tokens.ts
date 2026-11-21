/**
 * Threadline design tokens — brand v2 ("every colour comes off the peacock").
 * Sources: Colour Palette, UI Colour System, Typography and Design System sheets (Nov 2026).
 * Palettes feed roles, roles feed components, components build screens.
 * Never use a raw hex in a component: read a role from `useTheme()`.
 */

/** The seven brand colours. Reference only — components use roles. */
export const brand = {
  paper: '#FEF6EE', // the ground it stands on — screens, 60%
  featherCream: '#FCE8CF', // face patch and wing — cards, wells, 60%
  peacockNavy: '#1A3C7B', // body and crest — primary, 30%
  midnight: '#0C1D3D', // outline — text and dark mode
  peacockTeal: '#0F5D6C', // tail fan — secondary
  marigold: '#F99C21', // beak, legs, feather eyes — the 10% spark
  sindoor: '#C8432A', // the heart — errors only
} as const;

/** Material 3 tonal palettes generated from the mascot colours (UI Colour System sheet). */
export const palettes = {
  primary: { 0: '#000000', 10: '#001944', 20: '#032D6C', 30: '#244584', 40: '#3F5D9D', 50: '#5876B8', 60: '#728FD4', 70: '#8DAAF0', 80: '#B0C6FF', 90: '#D9E2FF', 95: '#EDF0FF', 99: '#FEFBFF', 100: '#FFFFFF' },
  secondary: { 0: '#000000', 10: '#001F26', 20: '#0B353E', 30: '#264C55', 40: '#3F646D', 50: '#587D87', 60: '#7197A1', 70: '#8CB1BC', 80: '#A6CDD8', 90: '#C2E9F4', 95: '#D7F6FF', 99: '#F8FDFF', 100: '#FFFFFF' },
  tertiary: { 0: '#000000', 10: '#2C1700', 20: '#492900', 30: '#683D00', 40: '#895100', 50: '#AC6700', 60: '#CF7E00', 70: '#F29619', 80: '#FFB86C', 90: '#FFDCBC', 95: '#FFEEE0', 99: '#FFFBFF', 100: '#FFFFFF' },
  error: { 0: '#000000', 10: '#3E0400', 20: '#650B00', 30: '#8C1803', 40: '#AE311A', 50: '#D0492F', 60: '#F36246', 70: '#FF8A73', 80: '#FFB4A5', 90: '#FFDAD3', 95: '#FFEDE9', 99: '#FFFBFF', 100: '#FFFFFF' },
  neutral: { 0: '#000000', 10: '#211A10', 20: '#372F24', 30: '#4F4539', 40: '#675D4F', 50: '#817567', 60: '#9B8F80', 70: '#B6A99A', 80: '#D2C4B4', 90: '#EFE0CF', 95: '#FEEEDD', 99: '#FFFBFF', 100: '#FFFFFF' },
  ink: { 0: '#000000', 10: '#0D1B36', 20: '#23304D', 30: '#3A4664', 40: '#515E7D', 50: '#6A7797', 60: '#8390B2', 70: '#9EABCE', 80: '#B9C6EA', 90: '#D9E2FF', 95: '#EDF0FF', 99: '#FEFBFF', 100: '#FFFFFF' },
} as const;

/** Material 3 colour roles (with the Apple HIG equivalent noted in the brand sheet). */
export type ColorRoles = {
  primary: string; onPrimary: string; primaryContainer: string; onPrimaryContainer: string;
  secondary: string; onSecondary: string; secondaryContainer: string; onSecondaryContainer: string;
  tertiary: string; onTertiary: string; tertiaryContainer: string; onTertiaryContainer: string;
  error: string; onError: string; errorContainer: string; onErrorContainer: string;
  surface: string; surfaceDim: string; surfaceBright: string;
  surfaceContainerLowest: string; surfaceContainerLow: string; surfaceContainer: string;
  surfaceContainerHigh: string; surfaceContainerHighest: string;
  onSurface: string; onSurfaceVariant: string;
  outline: string; outlineVariant: string;
  inverseSurface: string; inverseOnSurface: string; inversePrimary: string;
  scrim: string;
  /** Feather Cream disc the mascot sits on in dark mode (Brand §06). */
  mascotDisc: string;
};

export const lightRoles: ColorRoles = {
  primary: '#1A3C7B', onPrimary: '#FEF6EE', primaryContainer: '#D9E2FF', onPrimaryContainer: '#001944',
  secondary: '#0F5D6C', onSecondary: '#FFFFFF', secondaryContainer: '#C2E9F4', onSecondaryContainer: '#001F26',
  tertiary: '#895100', onTertiary: '#FFFFFF', tertiaryContainer: '#F99C21', onTertiaryContainer: '#0C1D3D',
  error: '#AE311A', onError: '#FFFFFF', errorContainer: '#FFDAD3', onErrorContainer: '#3E0400',
  surface: '#FEF6EE', surfaceDim: '#EFE0CF', surfaceBright: '#FFFBFF',
  surfaceContainerLowest: '#FFFBF7', surfaceContainerLow: '#FFF2E3', surfaceContainer: '#FBECDA',
  surfaceContainerHigh: '#F5E6D5', surfaceContainerHighest: '#EFE0CF',
  onSurface: '#0C1D3D', onSurfaceVariant: '#3A4664',
  outline: '#6A7797', outlineVariant: '#D2C4B4',
  inverseSurface: '#0C1D3D', inverseOnSurface: '#FEF6EE', inversePrimary: '#B0C6FF',
  scrim: 'rgba(12,29,61,0.32)',
  mascotDisc: '#FCE8CF',
};

export const darkRoles: ColorRoles = {
  primary: '#B0C6FF', onPrimary: '#032D6C', primaryContainer: '#244584', onPrimaryContainer: '#D9E2FF',
  secondary: '#A6CDD8', onSecondary: '#0B353E', secondaryContainer: '#264C55', onSecondaryContainer: '#C2E9F4',
  tertiary: '#FFB86C', onTertiary: '#492900', tertiaryContainer: '#F99C21', onTertiaryContainer: '#0C1D3D',
  error: '#FFB4A5', onError: '#650B00', errorContainer: '#8C1803', onErrorContainer: '#FFDAD3',
  surface: '#04122E', surfaceDim: '#04122E', surfaceBright: '#23304D',
  surfaceContainerLowest: '#020C22', surfaceContainerLow: '#0A1934', surfaceContainer: '#111F3B',
  surfaceContainerHigh: '#1A2946', surfaceContainerHighest: '#23304D',
  onSurface: '#EFE0CF', onSurfaceVariant: '#B9C6EA',
  outline: '#8390B2', outlineVariant: '#3A4664',
  inverseSurface: '#EFE0CF', inverseOnSurface: '#0C1D3D', inversePrimary: '#1A3C7B',
  scrim: 'rgba(0,0,0,0.32)',
  mascotDisc: '#FCE8CF',
};

/** Font family names as registered with expo-font (see theme/fonts.ts). */
export const fonts = {
  serif: 'YoungSerif_400Regular',
  sans: 'DMSans_400Regular',
  sansMedium: 'DMSans_500Medium',
  sansSemiBold: 'DMSans_600SemiBold',
  sansBold: 'DMSans_700Bold',
  mono: 'RobotoMono_400Regular',
  monoMedium: 'RobotoMono_500Medium',
} as const;

/**
 * Type scale: Material 3 roles with the matching Apple text style.
 * Young Serif: display/headline/titleLarge only — never below 22, never in buttons or body.
 * DM Sans: everything you read and tap. Roboto Mono: numbers that get compared.
 */
export const typeScale = {
  displayLarge: { fontFamily: fonts.serif, fontSize: 57, lineHeight: 64 },
  displayMedium: { fontFamily: fonts.serif, fontSize: 45, lineHeight: 52 },
  displaySmall: { fontFamily: fonts.serif, fontSize: 36, lineHeight: 44 },
  headlineLarge: { fontFamily: fonts.serif, fontSize: 32, lineHeight: 40 },
  headlineMedium: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 36 },
  headlineSmall: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 32 },
  titleLarge: { fontFamily: fonts.serif, fontSize: 22, lineHeight: 28 },
  titleMedium: { fontFamily: fonts.sansSemiBold, fontSize: 16, lineHeight: 24 },
  titleSmall: { fontFamily: fonts.sansSemiBold, fontSize: 14, lineHeight: 20 },
  bodyLarge: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 24 },
  bodyMedium: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20 },
  bodySmall: { fontFamily: fonts.sans, fontSize: 12, lineHeight: 16 },
  labelLarge: { fontFamily: fonts.sansSemiBold, fontSize: 14, lineHeight: 20 },
  labelMedium: { fontFamily: fonts.sansSemiBold, fontSize: 12, lineHeight: 16 },
  labelSmall: { fontFamily: fonts.sansSemiBold, fontSize: 11, lineHeight: 16 },
  /** Prices, MOQ, quantities, lead times, order IDs. Tabular figures. */
  monoLarge: { fontFamily: fonts.monoMedium, fontSize: 16, lineHeight: 24, fontVariant: ['tabular-nums'] as const },
  monoMedium: { fontFamily: fonts.mono, fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] as const },
  monoSmall: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] as const },
} as const;
export type TypeRole = keyof typeof typeScale;

/** 4-point grid. Phone gutter 16, cards 12 apart, sections 32 apart. */
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;
export const layout = { screenMargin: 16, gridGutter: 12, cardGap: 12, sectionGap: 32, maxContentWidth: 640 } as const;

export const radius = { none: 0, xs: 4, sm: 8, md: 12, lg: 16, xl: 28, full: 999 } as const;

/** Tone does the lifting; one hard shadow (e-press) only under primary and marigold actions. */
export const elevation = {
  e0: {},
  e1: { shadowColor: '#0C1D3D', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  e2: { shadowColor: '#0C1D3D', shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  e3: { shadowColor: '#0C1D3D', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  /** Hard, unblurred; collapses on press. */
  press: { shadowColor: '#0C1D3D', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 3 }, elevation: 0 },
} as const;

/** Nothing moves past 300ms. Reduce Motion → 140ms crossfade. */
export const motion = {
  instant: 80,
  quick: 140,
  base: 200,
  emphasized: 280,
  cap: 300,
  easing: {
    standard: [0.2, 0, 0, 1] as const,
    emphasizedDecelerate: [0.05, 0.7, 0.1, 1] as const,
    emphasizedAccelerate: [0.3, 0, 0.8, 0.15] as const,
  },
} as const;

/** Touch targets: anything that commits is ≥48dp. Full-width actions are 52. */
export const touch = { min: 48, commit: 52, medium: 44, small: 32 } as const;

/** Mode colours for the tab bar indicator: designer = navy bar, maker = teal bar (Account board). */
export const modeAccent = { designer: 'primary', maker: 'secondary', ops: 'primary' } as const;
