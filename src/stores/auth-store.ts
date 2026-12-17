import { create } from 'zustand';

import { DEFAULT_STORE_SETTINGS } from '@/data/seed-catalog';
import { repository } from '@/services/repositories';
import type { StoreSettings, UserProfile } from '@/types/commerce';

import { useCartStore } from './cart-store';
import { useNotificationStore } from './notification-store';
import { useThemeStore } from './theme-store';
import { useWishlistStore } from './wishlist-store';

interface AuthState {
  user: UserProfile | null;
  storeSettings: StoreSettings;
  initialized: boolean;
  loading: boolean;
  bootstrap: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<UserProfile>;
  signUp: (params: {
    email: string;
    password: string;
    fullName: string;
    phone: string;
  }) => Promise<UserProfile>;
  updateProfile: (params: { fullName: string; phone: string }) => Promise<UserProfile>;
  signOut: () => Promise<void>;
}

async function syncUserScopedStores(user: UserProfile | null, previousUserId: string | null) {
  if (previousUserId && (!user || user.id !== previousUserId)) {
    await useCartStore.getState().clearCart();
  } else {
    await useCartStore.getState().syncWithCatalog();
  }
  await Promise.all([
    useWishlistStore.getState().loadForUser(user?.id ?? null),
    useNotificationStore.getState().bindForUser(user?.id ?? null),
  ]);
}

let bootstrapPromise: Promise<void> | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  storeSettings: { ...DEFAULT_STORE_SETTINGS },
  initialized: false,
  loading: false,

  bootstrap: async () => {
    if (bootstrapPromise) return bootstrapPromise;
    bootstrapPromise = (async () => {
      set({ loading: true });
      try {
        await Promise.all([
          useThemeStore.getState().hydrate(),
          useCartStore.getState().hydrate(),
        ]);
        const [user, settings] = await Promise.all([
          repository.getCurrentUser(),
          repository.getStoreSettings(),
        ]);
        set({
          user,
          storeSettings: settings,
          initialized: true,
          loading: false,
        });
        await syncUserScopedStores(user, null);
      } catch {
        set({ initialized: true, loading: false });
      } finally {
        bootstrapPromise = null;
      }
    })();
    return bootstrapPromise;
  },

  refreshSettings: async () => {
    try {
      const settings = await repository.getStoreSettings();
      set({ storeSettings: settings });
    } catch {
      // Keep cached settings
    }
  },

  signIn: async (email, password) => {
    const prevId = get().user?.id ?? null;
    set({ loading: true });
    try {
      const user = await repository.signIn(email, password);
      set({ user, loading: false });
      await syncUserScopedStores(user, prevId);
      return user;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  signUp: async (params) => {
    const prevId = get().user?.id ?? null;
    set({ loading: true });
    try {
      const user = await repository.signUp(params);
      set({ user, loading: false });
      await syncUserScopedStores(user, prevId);
      return user;
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  updateProfile: async (params) => {
    const updated = await repository.updateProfile(params);
    set({ user: updated });
    return updated;
  },

  signOut: async () => {
    const prevId = get().user?.id ?? null;
    set({ loading: true });
    try {
      await repository.signOut();
      set({ user: null, loading: false });
      await syncUserScopedStores(null, prevId);
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },
}));
