import type {
  Address,
  AdminDashboardMetrics,
  AppNotification,
  Banner,
  Category,
  Coupon,
  CreateOrderInput,
  Order,
  OrderStatus,
  Product,
  ProductFilterParams,
  ProductUpsertInput,
  Review,
  StoreSettings,
  UserProfile,
} from '@/types/commerce';

export interface PromptPaySession {
  qrPayload: string;
  promptpayId: string;
  promptpayAccountName: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  expiresAt: string;
  amount: number;
}

export interface CommerceRepository {
  // Auth
  getCurrentUser(): Promise<UserProfile | null>;
  signIn(email: string, password: string): Promise<UserProfile>;
  signUp(params: {
    email: string;
    password: string;
    fullName: string;
    phone: string;
  }): Promise<UserProfile>;
  signOut(): Promise<void>;
  resetPassword(email: string, newPassword?: string): Promise<void>;
  updateProfile(params: { fullName: string; phone: string }): Promise<UserProfile>;

  // Store & Catalog
  getStoreSettings(): Promise<StoreSettings>;
  getCategories(): Promise<Category[]>;
  getBanners(includeInactive?: boolean): Promise<Banner[]>;
  getProducts(filters?: ProductFilterParams): Promise<Product[]>;
  getProductById(productId: string): Promise<Product | null>;
  getCoupons(includeInactive?: boolean): Promise<Coupon[]>;
  findCouponByCode(code: string): Promise<Coupon | null>;

  // Wishlist
  getWishlistIds(userId: string): Promise<string[]>;
  toggleWishlist(userId: string, productId: string): Promise<string[]>;

  // Addresses
  getAddresses(userId: string): Promise<Address[]>;
  upsertAddress(
    userId: string,
    address: Omit<Address, 'id' | 'userId' | 'createdAt'> & { id?: string }
  ): Promise<Address>;
  deleteAddress(userId: string, addressId: string): Promise<void>;
  setDefaultAddress(userId: string, addressId: string): Promise<void>;

  // Orders & PromptPay Slip Workflow
  createOrder(userId: string, input: CreateOrderInput): Promise<Order>;
  getOrders(userId: string): Promise<Order[]>;
  getOrderById(orderId: string): Promise<Order | null>;
  cancelOrder(orderId: string, reason?: string): Promise<Order>;
  getPromptPaySession(orderId: string): Promise<PromptPaySession>;
  submitPaymentSlip(orderId: string, slipImageUri: string): Promise<Order>;
  subscribeToOrder(orderId: string, onChange: (order: Order) => void): () => void;

  // Reviews
  getProductReviews(productId: string): Promise<Review[]>;
  submitReview(params: {
    userId: string;
    orderId: string;
    productId: string;
    rating: number;
    comment: string;
  }): Promise<Review>;

  // Notifications
  getNotifications(userId: string): Promise<AppNotification[]>;
  markNotificationRead(notificationId: string): Promise<void>;
  markAllNotificationsRead(userId: string): Promise<void>;
  subscribeToNotifications(
    userId: string,
    onNew: (notification: AppNotification) => void
  ): () => void;

  // Admin
  getAdminDashboardMetrics(): Promise<AdminDashboardMetrics>;
  getAllOrdersAdmin(): Promise<Order[]>;
  approvePaymentSlipAdmin(orderId: string): Promise<Order>;
  rejectPaymentSlipAdmin(orderId: string, reason: string): Promise<Order>;
  updateOrderStatusAdmin(params: {
    orderId: string;
    status: OrderStatus;
    trackingCarrier?: string | null;
    trackingNumber?: string | null;
  }): Promise<Order>;
  upsertProductAdmin(input: ProductUpsertInput): Promise<Product>;
  deleteProductAdmin(productId: string): Promise<void>;
  uploadProductImage(localUri: string): Promise<string>;
  upsertCouponAdmin(coupon: Omit<Coupon, 'id' | 'usedCount'> & { id?: string }): Promise<Coupon>;
  deleteCouponAdmin(couponId: string): Promise<void>;
  upsertBannerAdmin(banner: Omit<Banner, 'id'> & { id?: string }): Promise<Banner>;
  deleteBannerAdmin(bannerId: string): Promise<void>;
  updateStoreSettingsAdmin(
    settings: Partial<Omit<StoreSettings, 'id'>>
  ): Promise<StoreSettings>;
}
