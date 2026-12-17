import { create } from 'zustand';

import { repository } from '@/services/repositories';
import type { AppNotification } from '@/types/commerce';

import { useToastStore } from './toast-store';

interface NotificationState {
  items: AppNotification[];
  unreadCount: number;
  loading: boolean;
  unsubscribe: (() => void) | null;
  bindForUser: (userId: string | null) => Promise<void>;
  refresh: (userId: string) => Promise<void>;
  markRead: (notificationId: string) => Promise<void>;
  markAllRead: (userId: string) => Promise<void>;
}

function countUnread(list: AppNotification[]): number {
  return list.reduce((acc, item) => acc + (item.isRead ? 0 : 1), 0);
}

let bindSequence = 0;
let activeUserId: string | null = null;

export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: [],
  unreadCount: 0,
  loading: false,
  unsubscribe: null,

  bindForUser: async (userId) => {
    const seq = ++bindSequence;
    activeUserId = userId;

    const prevUnsub = get().unsubscribe;
    if (prevUnsub) prevUnsub();

    if (!userId) {
      set({ items: [], unreadCount: 0, unsubscribe: null, loading: false });
      return;
    }

    set({ loading: true, unsubscribe: null });
    try {
      const list = await repository.getNotifications(userId);
      // Bail out if another bindForUser/signOut superseded this call while awaiting
      if (seq !== bindSequence || activeUserId !== userId) {
        return;
      }

      const unsub = repository.subscribeToNotifications(userId, (incoming) => {
        if (activeUserId !== userId) return;
        set((state) => {
          if (state.items.some((i) => i.id === incoming.id)) return state;
          const next = [incoming, ...state.items];
          return { items: next, unreadCount: countUnread(next) };
        });
        useToastStore.getState().show(incoming.title, 'success');
      });

      set({
        items: list,
        unreadCount: countUnread(list),
        unsubscribe: unsub,
        loading: false,
      });
    } catch {
      if (seq === bindSequence) {
        set({ loading: false, unsubscribe: null });
      }
    }
  },

  refresh: async (userId) => {
    try {
      const list = await repository.getNotifications(userId);
      if (activeUserId !== userId) return;
      set({ items: list, unreadCount: countUnread(list) });
    } catch {
      // Ignore refresh errors
    }
  },

  markRead: async (notificationId) => {
    set((state) => {
      const next = state.items.map((n) =>
        n.id === notificationId ? { ...n, isRead: true } : n
      );
      return { items: next, unreadCount: countUnread(next) };
    });
    try {
      await repository.markNotificationRead(notificationId);
    } catch {
      if (activeUserId) {
        void get().refresh(activeUserId);
      }
    }
  },

  markAllRead: async (userId) => {
    set((state) => ({
      items: state.items.map((n) => ({ ...n, isRead: true })),
      unreadCount: 0,
    }));
    try {
      await repository.markAllNotificationsRead(userId);
    } catch {
      if (activeUserId === userId) {
        void get().refresh(userId);
      }
    }
  },
}));
