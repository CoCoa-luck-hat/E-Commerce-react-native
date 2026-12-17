import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { repository } from '@/services/repositories';
import type { CartItem, Coupon, Product, ProductVariant } from '@/types/commerce';
import {
  type CartReconcileResult,
  reconcileCartWithCatalog,
  sanitizeCartItems,
} from '@/utils/cart-sync';

const CART_STORAGE_KEY = '@vela_studio_cart_v1';

interface PersistedCartPayload {
  items: CartItem[];
  appliedCoupon: Coupon | null;
}

interface CartState {
  items: CartItem[];
  appliedCoupon: Coupon | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  syncWithCatalog: () => Promise<CartReconcileResult>;
  addItem: (
    product: Product,
    variant: ProductVariant,
    quantity?: number
  ) => { ok: boolean; reason?: string };
  updateQuantity: (variantId: string, quantity: number) => void;
  removeItem: (variantId: string) => void;
  setAppliedCoupon: (coupon: Coupon | null) => void;
  clearCart: () => Promise<void>;
  getTotalCount: () => number;
  getSubtotal: () => number;
}

// Serialize AsyncStorage writes to prevent out-of-order overwrites on rapid taps
let cartWriteChain: Promise<void> = Promise.resolve();

function persistCart(items: CartItem[], appliedCoupon: Coupon | null): Promise<void> {
  const payload: PersistedCartPayload = { items, appliedCoupon };
  const serialized = JSON.stringify(payload);
  const next = cartWriteChain.then(
    async () => {
      try {
        await AsyncStorage.setItem(CART_STORAGE_KEY, serialized);
      } catch {
        // Ignore storage quota errors
      }
    },
    async () => {
      try {
        await AsyncStorage.setItem(CART_STORAGE_KEY, serialized);
      } catch {
        // Ignore storage quota errors
      }
    }
  );
  cartWriteChain = next;
  return next;
}

function sanitizePersistedCoupon(raw: unknown): Coupon | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const c = raw as Partial<Coupon>;
  if (
    typeof c.id !== 'string' ||
    typeof c.code !== 'string' ||
    (c.discountType !== 'percent' && c.discountType !== 'fixed') ||
    typeof c.discountValue !== 'number' ||
    !Number.isFinite(c.discountValue) ||
    c.discountValue <= 0
  ) {
    return null;
  }
  return c as Coupon;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  appliedCoupon: null,
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedCartPayload> | null;
        const cleanItems = sanitizeCartItems(parsed?.items);
        const cleanCoupon = cleanItems.length > 0 ? sanitizePersistedCoupon(parsed?.appliedCoupon) : null;
        set({
          items: cleanItems,
          appliedCoupon: cleanCoupon,
          hydrated: true,
        });
        return;
      }
    } catch {
      // Fall back to empty cart on corrupted JSON
    }
    set({ items: [], appliedCoupon: null, hydrated: true });
  },

  syncWithCatalog: async () => {
    const initial = get();
    if (initial.items.length === 0 && !initial.appliedCoupon) {
      return {
        items: [],
        appliedCoupon: null,
        adjusted: false,
        removedCount: 0,
        clampedCount: 0,
      };
    }

    try {
      const couponCode = initial.appliedCoupon?.code ?? null;
      const [products, liveCoupon] = await Promise.all([
        repository.getProducts(),
        couponCode ? repository.findCouponByCode(couponCode) : Promise.resolve(undefined),
      ]);

      // Read latest state after async fetch so concurrent add/remove isn't clobbered
      const latest = get();
      const effectiveLiveCoupon =
        latest.appliedCoupon?.code === couponCode ? liveCoupon : undefined;

      const result = reconcileCartWithCatalog(
        latest.items,
        latest.appliedCoupon,
        products,
        effectiveLiveCoupon
      );

      if (result.adjusted) {
        set({ items: result.items, appliedCoupon: result.appliedCoupon });
        await persistCart(result.items, result.appliedCoupon);
      }
      return result;
    } catch {
      return {
        items: get().items,
        appliedCoupon: get().appliedCoupon,
        adjusted: false,
        removedCount: 0,
        clampedCount: 0,
      };
    }
  },

  addItem: (product, variant, quantity = 1) => {
    if (!product.isActive || !variant.isActive || variant.stock <= 0) {
      return { ok: false, reason: 'ตัวเลือกสินค้านี้หมดชั่วคราว' };
    }
    if (variant.productId !== product.id) {
      return { ok: false, reason: 'ข้อมูลตัวเลือกสินค้าไม่ถูกต้อง' };
    }
    if (!Number.isFinite(variant.price) || variant.price < 0) {
      return { ok: false, reason: 'ราคาสินค้าไม่ถูกต้อง' };
    }

    const addQty = Math.floor(quantity);
    if (!Number.isFinite(addQty) || addQty <= 0) {
      return { ok: false, reason: 'จำนวนสินค้าต้องมากกว่า 0' };
    }

    const liveStock = Math.floor(variant.stock);
    const items = [...get().items];
    const existingIdx = items.findIndex((i) => i.variantId === variant.id);

    if (existingIdx >= 0) {
      const current = items[existingIdx];
      const nextQty = Math.min(liveStock, current.quantity + addQty);
      if (nextQty <= current.quantity) {
        return {
          ok: false,
          reason: `สินค้าคงเหลือสูงสุด ${liveStock} ชิ้นในสต็อก`,
        };
      }
      items[existingIdx] = {
        ...current,
        productName: product.name,
        variantLabel: `${variant.colorName} • ${variant.size}`,
        imageUrl: variant.imageUrl || product.images[0] || current.imageUrl,
        compareAtPrice: product.compareAtPrice ?? null,
        quantity: nextQty,
        maxStock: liveStock,
        unitPrice: variant.price,
      };
    } else {
      const safeQty = Math.min(liveStock, addQty);
      items.push({
        productId: product.id,
        variantId: variant.id,
        productName: product.name,
        variantLabel: `${variant.colorName} • ${variant.size}`,
        colorName: variant.colorName,
        colorHex: variant.colorHex,
        size: variant.size,
        imageUrl: variant.imageUrl || product.images[0] || '',
        unitPrice: variant.price,
        compareAtPrice: product.compareAtPrice ?? null,
        quantity: safeQty,
        maxStock: liveStock,
      });
    }

    set({ items });
    void persistCart(items, get().appliedCoupon);
    return { ok: true };
  },

  updateQuantity: (variantId, quantity) => {
    if (typeof quantity !== 'number' || !Number.isFinite(quantity)) return;
    const floored = Math.floor(quantity);

    const items = get()
      .items.map((item) => {
        if (item.variantId !== variantId) return item;
        const clamped = Math.min(item.maxStock, floored);
        return { ...item, quantity: clamped };
      })
      .filter((item) => item.quantity > 0);

    const coupon = items.length > 0 ? get().appliedCoupon : null;
    set({ items, appliedCoupon: coupon });
    void persistCart(items, coupon);
  },

  removeItem: (variantId) => {
    const items = get().items.filter((item) => item.variantId !== variantId);
    const coupon = items.length > 0 ? get().appliedCoupon : null;
    set({ items, appliedCoupon: coupon });
    void persistCart(items, coupon);
  },

  setAppliedCoupon: (coupon) => {
    const safeCoupon = get().items.length > 0 ? coupon : null;
    set({ appliedCoupon: safeCoupon });
    void persistCart(get().items, safeCoupon);
  },

  clearCart: async () => {
    set({ items: [], appliedCoupon: null });
    await persistCart([], null);
  },

  getTotalCount: () =>
    get().items.reduce((sum, i) => sum + (Number.isFinite(i.quantity) ? i.quantity : 0), 0),

  getSubtotal: () => {
    const raw = get().items.reduce(
      (sum, i) =>
        sum +
        (Number.isFinite(i.unitPrice) && Number.isFinite(i.quantity)
          ? i.unitPrice * i.quantity
          : 0),
      0
    );
    return Math.round(raw * 100) / 100;
  },
}));
