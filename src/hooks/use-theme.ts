import { Colors, type ThemePalette } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { type ThemePreference, useThemeStore } from '@/stores/theme-store';

export function useResolvedColorScheme(): 'light' | 'dark' {
  const systemScheme = useColorScheme();
  const mode = useThemeStore((s) => s.mode);
  if (mode === 'light' || mode === 'dark') return mode;
  return systemScheme === 'dark' ? 'dark' : 'light';
}

export function useTheme(): ThemePalette {
  const scheme = useResolvedColorScheme();
  return Colors[scheme];
}

export function useAppTheme(): {
  colors: ThemePalette;
  scheme: 'light' | 'dark';
  mode: ThemePreference;
  setMode: (mode: ThemePreference) => Promise<void>;
} {
  const scheme = useResolvedColorScheme();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  return {
    colors: Colors[scheme],
    scheme,
    mode,
    setMode,
  };
}
