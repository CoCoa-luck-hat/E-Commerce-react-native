import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_STORAGE_KEY = '@vela_studio_theme_v1';

interface ThemeState {
  mode: ThemePreference;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setMode: (mode: ThemePreference) => Promise<void>;
}

let themeWriteChain: Promise<void> = Promise.resolve();

export const useThemeStore = create<ThemeState>((set) => ({
  mode: 'system',
  hydrated: false,
  hydrate: async () => {
    try {
      const saved = await AsyncStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        set({ mode: saved, hydrated: true });
        return;
      }
    } catch {
      // Ignore read errors
    }
    set({ hydrated: true });
  },
  setMode: async (mode) => {
    if (mode !== 'system' && mode !== 'light' && mode !== 'dark') return;
    set({ mode });
    const persist = async () => {
      try {
        await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
      } catch {
        // Ignore write errors
      }
    };
    const next = themeWriteChain.then(persist, persist);
    themeWriteChain = next;
    await next;
  },
}));
