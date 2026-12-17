import { Easing } from 'react-native-reanimated';

/**
 * VELA STUDIO — Editorial Fluid Motion Tokens
 * Smooth, high-damping springs and expo-out easing curves crafted for
 * luxury minimal fashion commerce (60/120fps on UI thread via Reanimated v4).
 */

export const SPRING_FLUID = {
  damping: 20,
  stiffness: 220,
  mass: 0.85,
} as const;

export const SPRING_SNAPPY = {
  damping: 16,
  stiffness: 320,
  mass: 0.72,
} as const;

export const SPRING_GENTLE = {
  damping: 24,
  stiffness: 150,
  mass: 1,
} as const;

export const TIMING_EDITORIAL = {
  duration: 300,
  easing: Easing.bezier(0.22, 1, 0.36, 1),
} as const;

export const TIMING_FAST = {
  duration: 180,
  easing: Easing.out(Easing.cubic),
} as const;

export const STAGGER_STEP_MS = 45;
export const STAGGER_MAX_ITEMS = 8;

export function getStaggerDelay(index: number): number {
  return Math.min(index, STAGGER_MAX_ITEMS) * STAGGER_STEP_MS;
}
