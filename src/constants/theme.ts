import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    background: '#FAF9F6',
    surface: '#FFFFFF',
    surfaceSubtle: '#F2F0EC',
    backgroundElement: '#F2F0EC',
    backgroundSelected: '#E6E3DC',
    imageCanvas: '#F2F0EC',
    text: '#141413',
    textSecondary: '#5A5752',
    textMuted: '#6E6B64',
    accent: '#141413',
    accentText: '#FAF9F6',
    warmAccent: '#A34B2A',
    warmAccentSoft: '#FAF0EB',
    warmAccentText: '#FFFFFF',
    border: '#E6E3DC',
    borderStrong: '#CFCBC2',
    success: '#245E44',
    successSoft: '#E6F4EC',
    warning: '#8A5608',
    warningSoft: '#FEF6E6',
    danger: '#B91C1C',
    dangerSoft: '#FDECEC',
    dangerText: '#FFFFFF',
    info: '#1D4ED8',
    infoSoft: '#EBF2FE',
    overlay: 'rgba(20, 20, 19, 0.52)',
    tabBar: '#FFFFFF',
    cardShadow: 'rgba(20, 20, 19, 0.06)',
  },
  dark: {
    background: '#111110',
    surface: '#1A1A18',
    surfaceSubtle: '#242320',
    backgroundElement: '#242320',
    backgroundSelected: '#2F2E2A',
    imageCanvas: '#242320',
    text: '#F5F4F0',
    textSecondary: '#B8B4AC',
    textMuted: '#949088',
    accent: '#F5F4F0',
    accentText: '#141413',
    warmAccent: '#E28465',
    warmAccentSoft: '#35221B',
    warmAccentText: '#141413',
    border: '#2D2C28',
    borderStrong: '#43413B',
    success: '#4ADE80',
    successSoft: '#163022',
    warning: '#FBBF24',
    warningSoft: '#332812',
    danger: '#F87171',
    dangerSoft: '#361A1A',
    dangerText: '#141413',
    info: '#60A5FA',
    infoSoft: '#17263D',
    overlay: 'rgba(0, 0, 0, 0.74)',
    tabBar: '#161614',
    cardShadow: 'rgba(0, 0, 0, 0.3)',
  },
} as const;

export type ThemePalette = (typeof Colors)['light'] | (typeof Colors)['dark'];
export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  twoHalf: 12,
  three: 16,
  four: 24,
  five: 32,
  six: 48,
} as const;

export const Radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const Typography = {
  display: {
    fontSize: 28,
    lineHeight: 40,
    fontWeight: '700' as const,
    letterSpacing: -0.4,
  },
  title: {
    fontSize: 22,
    lineHeight: 33,
    fontWeight: '700' as const,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 17,
    lineHeight: 26,
    fontWeight: '600' as const,
  },
  body: {
    fontSize: 15,
    lineHeight: 24,
    fontWeight: '400' as const,
  },
  bodyBold: {
    fontSize: 15,
    lineHeight: 24,
    fontWeight: '600' as const,
  },
  caption: {
    fontSize: 13,
    lineHeight: 21,
    fontWeight: '400' as const,
  },
  captionBold: {
    fontSize: 13,
    lineHeight: 21,
    fontWeight: '600' as const,
  },
  micro: {
    fontSize: 11,
    lineHeight: 18,
    fontWeight: '600' as const,
    letterSpacing: 0.4,
  },
} as const;

export const BottomTabInset = Platform.select({ ios: 24, android: 16 }) ?? 16;
export const MaxContentWidth = 960;

export const WebPointerStyle =
  Platform.OS === 'web' ? ({ cursor: 'pointer' } as const) : undefined;

export const WebNotAllowedStyle =
  Platform.OS === 'web' ? ({ cursor: 'not-allowed' } as const) : undefined;

export function getResponsiveColumns(windowWidth: number): number {
  if (windowWidth >= 900) return 4;
  if (windowWidth >= 640) return 3;
  return 2;
}
