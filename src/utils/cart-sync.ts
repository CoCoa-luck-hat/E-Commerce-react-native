import type { CartItem, Coupon, Product, ProductVariant } from '@/types/commerce';

import { isSafeMediaUrl, sanitizeText } from './security';

export interface CartReconcileResult {
  items: CartItem[];
  appliedCoupon: Coupon | null;
  adjusted: boolean;
  removedCount: number;
  clampedCount: number;
}

/**
 * Sanitizes persisted cart items loaded from AsyncStorage, dropping corrupted entries
 * and deduplicating by variantId.
 */
export function sanitizeCartItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const byVariant = new Map<string, CartItem>();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<CartItem>;
    if (
      typeof item.productId !== 'string' ||
      !item.productId.trim() ||
      typeof item.variantId !== 'string' ||
      !item.variantId.trim()
    ) {
      continue;
    }

    const unitPrice = Number(item.unitPrice);
    const maxStock = Math.floor(Number(item.maxStock));
    const quantity = Math.floor(Number(item.quantity));

    if (
      !Number.isFinite(unitPrice) ||
      unitPrice < 0 ||
      !Number.isFinite(maxStock) ||
      maxStock <= 0 ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      continue;
    }

    const clampedQty = Math.min(maxStock, quantity);
    const safeImage =
      typeof item.imageUrl === 'string' && isSafeMediaUrl(item.imageUrl)
        ? item.imageUrl.trim()
        : '';

    const compareAt =
      item.compareAtPrice != null &&
      Number.isFinite(Number(item.compareAtPrice)) &&
      Number(item.compareAtPrice) >= 0
        ? Number(item.compareAtPrice)
        : null;

    const existing = byVariant.get(item.variantId);
    if (existing) {
      existing.quantity = Math.min(existing.maxStock, existing.quantity + clampedQty);
    } else {
      byVariant.set(item.variantId, {
        productId: item.productId.trim(),
        variantId: item.variantId.trim(),
        productName: sanitizeText(item.productName, 200) || 'สินค้า',
        variantLabel: sanitizeText(item.variantLabel, 120) || '',
        colorName: sanitizeText(item.colorName, 60) || '',
        colorHex:
          typeof item.colorHex === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(item.colorHex.trim())
            ? item.colorHex.trim()
            : '#141413',
        size: sanitizeText(item.size, 40) || '',
        imageUrl: safeImage,
        unitPrice,
        compareAtPrice: compareAt,
        quantity: clampedQty,
        maxStock,
      });
    }
  }

  return Array.from(byVariant.values());
}

/**
 * Reconciles cart items and applied coupon against the live catalog in O(N + M).
 * - Removes items whose product or variant is missing, inactive, or out of stock.
 * - Clamps item quantities to live variant stock and syncs maxStock, unitPrice, and metadata.
 * - Clears or refreshes the applied coupon if a live coupon snapshot is provided.
 */
export function reconcileCartWithCatalog(
  items: CartItem[],
  appliedCoupon: Coupon | null,
  products: Product[],
  liveCoupon?: Coupon | null,
  now = new Date()
): CartReconcileResult {
  const variantLookup = new Map<string, { product: Product; variant: ProductVariant }>();

  for (const product of products) {
    if (!product.isActive) continue;
    for (const variant of product.variants) {
      if (!variant.isActive) continue;
      variantLookup.set(variant.id, { product, variant });
    }
  }

  const nextItems: CartItem[] = [];
  let adjusted = false;
  let removedCount = 0;
  let clampedCount = 0;

  for (const item of items) {
    const match = variantLookup.get(item.variantId);
    if (!match || match.product.id !== item.productId || match.variant.stock <= 0) {
      removedCount += 1;
      adjusted = true;
      continue;
    }

    const { product, variant } = match;
    const liveStock = Math.max(0, Math.floor(variant.stock));
    const safeQty = Math.max(1, Math.min(liveStock, Math.floor(item.quantity)));
    if (safeQty !== item.quantity) {
      clampedCount += 1;
      adjusted = true;
    }

    const liveImage = variant.imageUrl || product.images[0] || '';
    const liveLabel = `${variant.colorName} • ${variant.size}`;
    const liveCompareAt = product.compareAtPrice ?? null;

    if (
      item.maxStock !== liveStock ||
      item.unitPrice !== variant.price ||
      item.productName !== product.name ||
      item.variantLabel !== liveLabel ||
      item.imageUrl !== liveImage ||
      (item.compareAtPrice ?? null) !== liveCompareAt
    ) {
      adjusted = true;
    }

    nextItems.push({
      ...item,
      productName: product.name,
      variantLabel: liveLabel,
      colorName: variant.colorName,
      colorHex: variant.colorHex,
      size: variant.size,
      imageUrl: liveImage,
      unitPrice: variant.price,
      compareAtPrice: liveCompareAt,
      quantity: safeQty,
      maxStock: liveStock,
    });
  }

  let nextCoupon = appliedCoupon;
  if (nextItems.length === 0) {
    if (nextCoupon !== null) {
      nextCoupon = null;
      adjusted = true;
    }
  } else if (appliedCoupon && liveCoupon !== undefined) {
    if (!liveCoupon || !liveCoupon.isActive) {
      nextCoupon = null;
      adjusted = true;
    } else {
      const expMs = liveCoupon.expiresAt ? new Date(liveCoupon.expiresAt).getTime() : null;
      const expired = expMs !== null && (!Number.isFinite(expMs) || expMs <= now.getTime());
      const exhausted =
        liveCoupon.usageLimit != null &&
        (!Number.isFinite(liveCoupon.usageLimit) ||
          liveCoupon.usageLimit <= 0 ||
          liveCoupon.usedCount >= liveCoupon.usageLimit);

      if (expired || exhausted) {
        nextCoupon = null;
        adjusted = true;
      } else {
        if (
          liveCoupon.usedCount !== appliedCoupon.usedCount ||
          liveCoupon.discountValue !== appliedCoupon.discountValue ||
          liveCoupon.minSpend !== appliedCoupon.minSpend ||
          liveCoupon.maxDiscount !== appliedCoupon.maxDiscount
        ) {
          adjusted = true;
        }
        nextCoupon = liveCoupon;
      }
    }
  }

  return {
    items: nextItems,
    appliedCoupon: nextCoupon,
    adjusted,
    removedCount,
    clampedCount,
  };
}
