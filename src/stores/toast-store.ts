import { create } from 'zustand';

export type ToastTone = 'default' | 'success' | 'warning' | 'danger';

export interface ToastMessage {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastState {
  toast: ToastMessage | null;
  show: (message: string, tone?: ToastTone, durationMs?: number) => void;
  dismiss: () => void;
}

let timerRef: ReturnType<typeof setTimeout> | null = null;
let toastSeq = 0;

export const useToastStore = create<ToastState>((set) => ({
  toast: null,
  show: (message, tone = 'default', durationMs = 2800) => {
    if (timerRef) {
      clearTimeout(timerRef);
      timerRef = null;
    }
    const safeDuration =
      typeof durationMs === 'number' && Number.isFinite(durationMs)
        ? Math.min(15_000, Math.max(500, durationMs))
        : 2800;
    const id = `${Date.now()}-${++toastSeq}`;
    set({ toast: { id, message, tone } });
    timerRef = setTimeout(() => {
      timerRef = null;
      set((state) => (state.toast?.id === id ? { toast: null } : state));
    }, safeDuration);
  },
  dismiss: () => {
    if (timerRef) {
      clearTimeout(timerRef);
      timerRef = null;
    }
    set({ toast: null });
  },
}));
