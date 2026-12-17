import { create } from 'zustand';

import { repository } from '@/services/repositories';

interface WishlistState {
  productIds: string[];
  loading: boolean;
  loadForUser: (userId: string | null) => Promise<void>;
  toggle: (userId: string, productId: string) => Promise<boolean>;
  clear: () => void;
}

let loadSequence = 0;

export const useWishlistStore = create<WishlistState>((set, get) => ({
  productIds: [],
  loading: false,

  loadForUser: async (userId) => {
    const seq = ++loadSequence;
    if (!userId) {
      set({ productIds: [], loading: false });
      return;
    }
    set({ loading: true });
    try {
      const ids = await repository.getWishlistIds(userId);
      if (seq !== loadSequence) return;
      set({ productIds: ids, loading: false });
    } catch {
      if (seq === loadSequence) {
        set({ loading: false });
      }
    }
  },

  toggle: async (userId, productId) => {
    const previous = get().productIds;
    const wasSaved = previous.includes(productId);
    const optimistic = wasSaved
      ? previous.filter((id) => id !== productId)
      : [...previous, productId];
    set({ productIds: optimistic });

    try {
      const synced = await repository.toggleWishlist(userId, productId);
      set({ productIds: synced });
      return !wasSaved;
    } catch {
      // Properly revert optimistic update to pre-toggle snapshot
      set({ productIds: previous });
      return wasSaved;
    }
  },

  clear: () => {
    loadSequence += 1;
    set({ productIds: [] });
  },
}));
