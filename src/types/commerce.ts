export type UserRole = 'customer' | 'admin';

export type OrderStatus =
  | 'pending_payment'
  | 'verifying_slip'
  | 'paid'
  | 'confirmed'
  | 'packing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'promptpay' | 'cod';

export type ShippingMethod = 'standard' | 'express';

export type PaymentStatus =
  | 'pending'
  | 'verifying'
  | 'succeeded'
  | 'rejected'
  | 'failed'
  | 'expired'
  | 'cancelled';

export type CouponDiscountType = 'percent' | 'fixed';

export type ProductSortOption =
  | 'featured'
  | 'newest'
  | 'best_selling'
  | 'price_asc'
  | 'price_desc';

export type SizeGuideCategory = 'tops' | 'bottoms' | 'shoes' | 'bags' | 'accessories';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  avatarUrl?: string | null;
  role: UserRole;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  colorName: string;
  colorHex: string;
  size: string;
  price: number;
  stock: number;
  imageUrl?: string | null;
  isActive: boolean;
}

export interface Product {
  id: string;
  categoryId: string;
  categorySlug?: string;
  categoryName?: string;
  name: string;
  slug: string;
  description: string;
  careInstructions: string;
  sizeGuideType: SizeGuideCategory;
  basePrice: number;
  compareAtPrice?: number | null;
  images: string[];
  isFeatured: boolean;
  isFlashSale: boolean;
  flashSaleEndsAt?: string | null;
  isActive: boolean;
  soldCount: number;
  ratingAvg: number;
  ratingCount: number;
  createdAt: string;
  variants: ProductVariant[];
}

export interface CartItem {
  productId: string;
  variantId: string;
  productName: string;
  variantLabel: string;
  colorName: string;
  colorHex: string;
  size: string;
  imageUrl: string;
  unitPrice: number;
  compareAtPrice?: number | null;
  quantity: number;
  maxStock: number;
}

export interface Address {
  id: string;
  userId: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  subdistrict: string;
  district: string;
  province: string;
  postalCode: string;
  isDefault: boolean;
  createdAt?: string;
}

export interface AddressSnapshot {
  recipientName: string;
  phone: string;
  addressLine: string;
  subdistrict: string;
  district: string;
  province: string;
  postalCode: string;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  discountType: CouponDiscountType;
  discountValue: number;
  minSpend: number;
  maxDiscount?: number | null;
  usageLimit?: number | null;
  usedCount: number;
  expiresAt?: string | null;
  isActive: boolean;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  imageUrl: string;
  targetCategorySlug?: string | null;
  targetProductId?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface StoreSettings {
  id: number;
  storeName: string;
  standardShippingFee: number;
  expressShippingFee: number;
  freeShippingThreshold: number;
  promptpayExpiryMinutes: number;
  vatIncluded: boolean;
  promptpayId: string;
  promptpayAccountName: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  contactLineUrl: string;
  contactPhone: string;
  contactEmail: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  variantId: string;
  productName: string;
  variantLabel: string;
  imageUrl: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  hasReviewed?: boolean;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  provider: 'promptpay' | 'cod';
  providerPaymentId?: string | null;
  amount: number;
  currency: 'thb';
  status: PaymentStatus;
  qrPayload?: string | null;
  slipImageUrl?: string | null;
  slipUploadedAt?: string | null;
  slipRejectionReason?: string | null;
  expiresAt?: string | null;
  paidAt?: string | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerEmail?: string;
  customerName?: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  shippingMethod: ShippingMethod;
  shippingAddress: AddressSnapshot;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  couponId?: string | null;
  couponCode?: string | null;
  trackingCarrier?: string | null;
  trackingNumber?: string | null;
  note?: string | null;
  paidAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  items: OrderItem[];
  payment?: PaymentRecord | null;
}

export interface Review {
  id: string;
  productId: string;
  orderId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'payment' | 'order' | 'promo' | 'admin';
  orderId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface LowStockVariantItem {
  productId: string;
  productName: string;
  variantId: string;
  sku: string;
  colorName: string;
  size: string;
  stock: number;
  imageUrl?: string | null;
}

export interface AdminDashboardMetrics {
  todayRevenue: number;
  monthRevenue: number;
  totalRevenue: number;
  pendingPaymentCount: number;
  verifyingSlipCount: number;
  toFulfillCount: number;
  shippedCount: number;
  totalProducts: number;
  lowStockVariants: LowStockVariantItem[];
}

export interface ProductFilterParams {
  query?: string;
  categorySlug?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  size?: string | null;
  colorName?: string | null;
  inStockOnly?: boolean;
  flashSaleOnly?: boolean;
  featuredOnly?: boolean;
  sort?: ProductSortOption;
  includeInactive?: boolean;
}

export interface CreateOrderInput {
  items: {
    productId: string;
    variantId: string;
    quantity: number;
  }[];
  shippingAddress: AddressSnapshot;
  shippingMethod: ShippingMethod;
  paymentMethod: PaymentMethod;
  couponCode?: string | null;
  note?: string | null;
}

export interface ProductUpsertInput {
  id?: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string;
  careInstructions: string;
  sizeGuideType: SizeGuideCategory;
  basePrice: number;
  compareAtPrice?: number | null;
  images: string[];
  isFeatured: boolean;
  isFlashSale: boolean;
  flashSaleEndsAt?: string | null;
  isActive: boolean;
  variants: {
    id?: string;
    sku: string;
    colorName: string;
    colorHex: string;
    size: string;
    price: number;
    stock: number;
    imageUrl?: string | null;
    isActive: boolean;
  }[];
}
