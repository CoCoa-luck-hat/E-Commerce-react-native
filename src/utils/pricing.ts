import type { Coupon, ShippingMethod, StoreSettings } from '@/types/commerce';

export interface CouponValidationResult {
  valid: boolean;
  reason?: string;
  discountAmount: number;
}

export function validateCoupon(
  coupon: Coupon | null | undefined,
  subtotal: number,
  now = new Date()
): CouponValidationResult {
  if (!Number.isFinite(subtotal) || subtotal < 0) {
    return { valid: false, reason: 'ยอดสั่งซื้อไม่ถูกต้อง', discountAmount: 0 };
  }

  if (!coupon) {
    return { valid: false, reason: 'ไม่พบโค้ดส่วนลดนี้ในระบบ', discountAmount: 0 };
  }

  if (!coupon.isActive) {
    return { valid: false, reason: 'โค้ดส่วนลดนี้ถูกปิดใช้งานแล้ว', discountAmount: 0 };
  }

  if (coupon.expiresAt) {
    const expMs = new Date(coupon.expiresAt).getTime();
    if (!Number.isFinite(expMs) || expMs <= now.getTime()) {
      return { valid: false, reason: 'โค้ดส่วนลดนี้หมดอายุแล้ว', discountAmount: 0 };
    }
  }

  if (
    coupon.usageLimit != null &&
    (!Number.isFinite(coupon.usageLimit) ||
      coupon.usageLimit <= 0 ||
      !Number.isFinite(coupon.usedCount) ||
      coupon.usedCount >= coupon.usageLimit)
  ) {
    return { valid: false, reason: 'สิทธิ์การใช้โค้ดส่วนลดนี้เต็มแล้ว', discountAmount: 0 };
  }

  const minSpend = Number.isFinite(coupon.minSpend) && coupon.minSpend >= 0 ? coupon.minSpend : 0;
  if (subtotal < minSpend) {
    const remaining = Math.ceil(minSpend - subtotal);
    return {
      valid: false,
      reason: `ช้อปเพิ่มอีก ฿${remaining.toLocaleString('th-TH')} เพื่อใช้โค้ดนี้ (ขั้นต่ำ ฿${minSpend.toLocaleString('th-TH')})`,
      discountAmount: 0,
    };
  }

  if (!Number.isFinite(coupon.discountValue) || coupon.discountValue <= 0) {
    return { valid: false, reason: 'ข้อมูลส่วนลดของคูปองไม่ถูกต้อง', discountAmount: 0 };
  }

  if (coupon.discountType === 'percent' && coupon.discountValue > 100) {
    return { valid: false, reason: 'ข้อมูลส่วนลดของคูปองไม่ถูกต้อง', discountAmount: 0 };
  }

  let discount = 0;
  if (coupon.discountType === 'percent') {
    discount = Math.round((subtotal * coupon.discountValue) / 100);
    if (
      coupon.maxDiscount != null &&
      Number.isFinite(coupon.maxDiscount) &&
      coupon.maxDiscount > 0
    ) {
      discount = Math.min(discount, Math.round(coupon.maxDiscount));
    }
  } else {
    discount = Math.round(coupon.discountValue);
  }

  discount = Number.isFinite(discount) ? Math.max(0, Math.min(discount, subtotal)) : 0;

  return {
    valid: true,
    discountAmount: discount,
  };
}

export type ShippingSettingsSlice = Pick<
  StoreSettings,
  'standardShippingFee' | 'expressShippingFee' | 'freeShippingThreshold'
>;

export function calculateShippingFee(
  subtotal: number,
  shippingMethod: ShippingMethod,
  settings: ShippingSettingsSlice
): number {
  if (!Number.isFinite(subtotal) || subtotal <= 0) return 0;
  const expressFee = Number.isFinite(settings.expressShippingFee)
    ? Math.max(0, Math.round(settings.expressShippingFee))
    : 0;
  const standardFee = Number.isFinite(settings.standardShippingFee)
    ? Math.max(0, Math.round(settings.standardShippingFee))
    : 0;
  const threshold = Number.isFinite(settings.freeShippingThreshold)
    ? Math.max(0, settings.freeShippingThreshold)
    : 0;

  if (shippingMethod === 'express') {
    return expressFee;
  }
  if (threshold > 0 && subtotal >= threshold) {
    return 0;
  }
  return standardFee;
}

export interface CheckoutPriceSummary {
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  qualifiesForFreeShipping: boolean;
  amountUntilFreeShipping: number;
  includedVatAmount: number;
}

export function calculateCheckoutSummary(params: {
  subtotal: number;
  shippingMethod: ShippingMethod;
  settings: ShippingSettingsSlice;
  coupon?: Coupon | null;
  now?: Date;
}): CheckoutPriceSummary {
  const subtotal = Number.isFinite(params.subtotal)
    ? Math.max(0, Math.round(params.subtotal))
    : 0;
  const couponResult = params.coupon
    ? validateCoupon(params.coupon, subtotal, params.now)
    : { valid: false, discountAmount: 0 };
  const discountAmount = couponResult.valid ? couponResult.discountAmount : 0;
  const shippingFee = calculateShippingFee(subtotal, params.shippingMethod, params.settings);
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

  const threshold = Number.isFinite(params.settings.freeShippingThreshold)
    ? Math.max(0, params.settings.freeShippingThreshold)
    : 0;
  const qualifiesForFreeShipping = threshold > 0 && subtotal >= threshold;
  const amountUntilFreeShipping = qualifiesForFreeShipping
    ? 0
    : Math.max(0, threshold - subtotal);

  // Prices in Thailand include 7% VAT: VAT portion = total * 7 / 107
  const includedVatAmount = Math.round(((totalAmount * 7) / 107) * 100) / 100;

  return {
    subtotal,
    discountAmount,
    shippingFee,
    totalAmount,
    qualifiesForFreeShipping,
    amountUntilFreeShipping,
    includedVatAmount,
  };
}
