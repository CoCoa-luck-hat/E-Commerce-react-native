import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_STORE_OWNERS,
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_PRODUCTS,
} from '@/data/seed-catalog';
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
  PaymentRecord,
  Product,
  ProductFilterParams,
  ProductUpsertInput,
  ProductVariant,
  Review,
  StoreSettings,
  UserProfile,
} from '@/types/commerce';
import {
  canCustomerCancelOrder,
  isValidThaiPostalCode,
  slugify,
} from '@/utils/format';
import { calculateShippingFee, validateCoupon } from '@/utils/pricing';
import { formatPromptPayTarget, generatePromptPayPayload } from '@/utils/promptpay';
import {
  assertSafeExternalUrl,
  assertSafeMediaUrl,
  hashPassword,
  isPasswordHash,
  isSafeExternalUrl,
  isSafeMediaUrl,
  isValidEmail,
  isValidHexColor,
  sanitizeText,
  validatePasswordStrength,
  verifyPassword,
} from '@/utils/security';

import type { CommerceRepository, PromptPaySession } from './types';

export const STORE_DB_KEY = '@vela_studio_store_db_v2';

const DEFAULT_FALLBACK_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=900&q=80';

const MAX_NOTIFICATIONS = 500;
const MAX_LOGIN_FAILURES = 5;
const LOGIN_COOLDOWN_MS = 30_000;

const REVENUE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'paid',
  'confirmed',
  'packing',
  'shipped',
  'delivered',
]);

const VALID_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'pending_payment',
  'verifying_slip',
  'paid',
  'confirmed',
  'packing',
  'shipped',
  'delivered',
  'cancelled',
]);

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

interface LocalUserRecord extends UserProfile {
  passwordHash: string;
  /** @deprecated Legacy plaintext field accepted only for automatic on-load migration */
  password?: string;
}

interface LocalStoreDatabase {
  users: LocalUserRecord[];
  currentUserId: string | null;
  settings: StoreSettings;
  categories: Category[];
  banners: Banner[];
  coupons: Coupon[];
  products: Product[];
  addresses: Address[];
  wishlists: Record<string, string[]>;
  orders: Order[];
  reviews: Review[];
  notifications: AppNotification[];
}

interface DbIndexes {
  version: number;
  userById: Map<string, LocalUserRecord>;
  userByEmail: Map<string, LocalUserRecord>;
  categoryById: Map<string, Category>;
  productById: Map<string, Product>;
  variantById: Map<string, { product: Product; variant: ProductVariant }>;
  couponById: Map<string, Coupon>;
  couponByCode: Map<string, Coupon>;
  orderById: Map<string, Order>;
  orderNumbers: Set<string>;
  reviewedKeys: Set<string>;
  reviewsByProductId: Map<string, Review[]>;
}

function makeInitialDb(): LocalStoreDatabase {
  return {
    users: INITIAL_STORE_OWNERS.map((u) => ({ ...u })),
    currentUserId: null,
    settings: { ...DEFAULT_STORE_SETTINGS },
    categories: SEED_CATEGORIES.map((c) => ({ ...c })),
    banners: SEED_BANNERS.map((b) => ({ ...b })),
    coupons: SEED_COUPONS.map((c) => ({ ...c, usedCount: 0 })),
    products: SEED_PRODUCTS.map((p) => ({
      ...p,
      images: [...p.images],
      variants: p.variants.map((v) => ({ ...v })),
    })),
    addresses: [],
    wishlists: {},
    orders: [],
    reviews: [],
    notifications: [],
  };
}

function uid(prefix: string): string {
  const cryptoObj = globalThis.crypto;
  let rand = '';
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buf = new Uint8Array(4);
    cryptoObj.getRandomValues(buf);
    rand = Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    rand = Math.random().toString(36).slice(2, 10);
  }
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function stripPassword(user: LocalUserRecord): UserProfile {
  const { passwordHash: _passwordHash, password: _legacyPassword, ...profile } = user;
  return { ...profile };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeNumber(value: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeSettings(raw: unknown): { settings: StoreSettings; changed: boolean } {
  if (!isPlainObject(raw)) {
    return { settings: { ...DEFAULT_STORE_SETTINGS }, changed: true };
  }
  const merged = { ...DEFAULT_STORE_SETTINGS, ...(raw as Partial<StoreSettings>) };
  let changed = false;

  const contactLineRaw = typeof merged.contactLineUrl === 'string' ? merged.contactLineUrl.trim() : '';
  let contactLineUrl = contactLineRaw;
  if (contactLineRaw && !isSafeExternalUrl(contactLineRaw)) {
    contactLineUrl = DEFAULT_STORE_SETTINGS.contactLineUrl;
    changed = true;
  }

  const sanitized: StoreSettings = {
    id: 1,
    storeName: sanitizeText(merged.storeName, 100) || DEFAULT_STORE_SETTINGS.storeName,
    standardShippingFee: sanitizeNumber(
      merged.standardShippingFee,
      DEFAULT_STORE_SETTINGS.standardShippingFee,
      0,
      100_000
    ),
    expressShippingFee: sanitizeNumber(
      merged.expressShippingFee,
      DEFAULT_STORE_SETTINGS.expressShippingFee,
      0,
      100_000
    ),
    freeShippingThreshold: sanitizeNumber(
      merged.freeShippingThreshold,
      DEFAULT_STORE_SETTINGS.freeShippingThreshold,
      0,
      10_000_000
    ),
    promptpayExpiryMinutes: Math.round(
      sanitizeNumber(
        merged.promptpayExpiryMinutes,
        DEFAULT_STORE_SETTINGS.promptpayExpiryMinutes,
        5,
        60
      )
    ),
    vatIncluded: Boolean(merged.vatIncluded),
    promptpayId: sanitizeText(merged.promptpayId, 32) || DEFAULT_STORE_SETTINGS.promptpayId,
    promptpayAccountName:
      sanitizeText(merged.promptpayAccountName, 120) || DEFAULT_STORE_SETTINGS.promptpayAccountName,
    bankName: sanitizeText(merged.bankName, 100),
    bankAccountNumber: sanitizeText(merged.bankAccountNumber, 40),
    bankAccountName: sanitizeText(merged.bankAccountName, 120),
    contactLineUrl,
    contactPhone: sanitizeText(merged.contactPhone, 30),
    contactEmail: sanitizeText(merged.contactEmail, 120),
  };

  return { settings: sanitized, changed };
}

function hydrateSafeDb(raw: unknown): { db: LocalStoreDatabase; shouldPersist: boolean } {
  if (!isPlainObject(raw)) {
    return { db: makeInitialDb(), shouldPersist: true };
  }

  let shouldPersist = false;
  const defaults = makeInitialDb();

  const { settings, changed: settingsChanged } = sanitizeSettings(raw.settings);
  if (settingsChanged) shouldPersist = true;

  // Users + automatic legacy plaintext password migration to PBKDF2-HMAC-SHA256
  let users: LocalUserRecord[] = [];
  if (Array.isArray(raw.users)) {
    for (const entry of raw.users) {
      if (!isPlainObject(entry)) {
        shouldPersist = true;
        continue;
      }
      const id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : null;
      const email = typeof entry.email === 'string' && entry.email.trim() ? entry.email.trim().toLowerCase() : null;
      if (!id || !email) {
        shouldPersist = true;
        continue;
      }

      let passwordHash: string | null = null;
      if (isPasswordHash(entry.passwordHash)) {
        passwordHash = entry.passwordHash;
        if ('password' in entry && entry.password !== undefined) {
          shouldPersist = true;
        }
      } else if (typeof entry.password === 'string' && entry.password.length > 0) {
        // Transparent migration from legacy plaintext storage
        passwordHash = hashPassword(entry.password);
        shouldPersist = true;
      } else {
        const seedOwner = INITIAL_STORE_OWNERS.find((o) => o.email.toLowerCase() === email);
        if (seedOwner) {
          passwordHash = seedOwner.passwordHash;
          shouldPersist = true;
        } else {
          shouldPersist = true;
          continue;
        }
      }

      const role = entry.role === 'admin' ? 'admin' : 'customer';
      users.push({
        id,
        email,
        passwordHash,
        fullName: sanitizeText(entry.fullName, 100) || email,
        phone: sanitizeText(entry.phone, 24),
        avatarUrl:
          typeof entry.avatarUrl === 'string' && isSafeMediaUrl(entry.avatarUrl)
            ? entry.avatarUrl.trim()
            : null,
        role,
        createdAt:
          typeof entry.createdAt === 'string' && Number.isFinite(new Date(entry.createdAt).getTime())
            ? entry.createdAt
            : new Date().toISOString(),
      });
    }
  } else {
    shouldPersist = true;
  }

  if (users.length === 0) {
    users = defaults.users;
    shouldPersist = true;
  }

  const userIds = new Set(users.map((u) => u.id));
  const currentUserId =
    typeof raw.currentUserId === 'string' && userIds.has(raw.currentUserId)
      ? raw.currentUserId
      : null;
  if (raw.currentUserId !== currentUserId) {
    shouldPersist = true;
  }

  const categories = Array.isArray(raw.categories)
    ? (raw.categories.filter(isPlainObject) as unknown as Category[])
    : ((shouldPersist = true), defaults.categories);

  const banners = Array.isArray(raw.banners)
    ? (raw.banners.filter(isPlainObject) as unknown as Banner[]).map((b) => {
        if (typeof b.imageUrl === 'string' && !isSafeMediaUrl(b.imageUrl)) {
          shouldPersist = true;
          return { ...b, imageUrl: DEFAULT_FALLBACK_PRODUCT_IMAGE };
        }
        return b;
      })
    : ((shouldPersist = true), defaults.banners);

  const coupons = Array.isArray(raw.coupons)
    ? (raw.coupons.filter(isPlainObject) as unknown as Coupon[])
    : ((shouldPersist = true), defaults.coupons);

  const products = Array.isArray(raw.products)
    ? (raw.products.filter(
        (p) => isPlainObject(p) && Array.isArray(p.variants) && Array.isArray(p.images)
      ) as unknown as Product[]).map((p) => {
        const cleanImages = p.images.filter((uri) => isSafeMediaUrl(uri));
        const imagesChanged = cleanImages.length !== p.images.length;
        let variantsChanged = false;
        const cleanVariants = p.variants.map((v) => {
          if (v.imageUrl && !isSafeMediaUrl(v.imageUrl)) {
            variantsChanged = true;
            return { ...v, imageUrl: null };
          }
          return v;
        });
        if (imagesChanged || variantsChanged) {
          shouldPersist = true;
          return {
            ...p,
            images: cleanImages.length > 0 ? cleanImages : [DEFAULT_FALLBACK_PRODUCT_IMAGE],
            variants: cleanVariants,
          };
        }
        return p;
      })
    : ((shouldPersist = true), defaults.products);

  const addresses = Array.isArray(raw.addresses)
    ? (raw.addresses.filter(isPlainObject) as unknown as Address[])
    : ((shouldPersist = true), []);

  const orders = Array.isArray(raw.orders)
    ? (raw.orders.filter((o) => isPlainObject(o) && Array.isArray(o.items)) as unknown as Order[])
    : ((shouldPersist = true), []);

  const reviews = Array.isArray(raw.reviews)
    ? (raw.reviews.filter(isPlainObject) as unknown as Review[])
    : ((shouldPersist = true), []);

  const notifications = Array.isArray(raw.notifications)
    ? (raw.notifications.filter(isPlainObject) as unknown as AppNotification[])
    : ((shouldPersist = true), []);

  const wishlists: Record<string, string[]> = {};
  if (isPlainObject(raw.wishlists)) {
    for (const [key, val] of Object.entries(raw.wishlists)) {
      if (Array.isArray(val)) {
        wishlists[key] = val.filter((id): id is string => typeof id === 'string');
      } else {
        shouldPersist = true;
      }
    }
  } else if (raw.wishlists !== undefined) {
    shouldPersist = true;
  }

  return {
    db: {
      users,
      currentUserId,
      settings,
      categories: categories.length > 0 ? categories : defaults.categories,
      banners,
      coupons,
      products,
      addresses,
      wishlists,
      orders,
      reviews,
      notifications,
    },
    shouldPersist,
  };
}

function buildIndexes(db: LocalStoreDatabase, version: number): DbIndexes {
  const userById = new Map<string, LocalUserRecord>();
  const userByEmail = new Map<string, LocalUserRecord>();
  for (const u of db.users) {
    userById.set(u.id, u);
    userByEmail.set(u.email.toLowerCase(), u);
  }

  const categoryById = new Map<string, Category>();
  for (const c of db.categories) {
    categoryById.set(c.id, c);
  }

  const productById = new Map<string, Product>();
  const variantById = new Map<string, { product: Product; variant: ProductVariant }>();
  for (const p of db.products) {
    productById.set(p.id, p);
    for (const v of p.variants) {
      variantById.set(v.id, { product: p, variant: v });
    }
  }

  const couponById = new Map<string, Coupon>();
  const couponByCode = new Map<string, Coupon>();
  for (const c of db.coupons) {
    couponById.set(c.id, c);
    couponByCode.set(c.code.toUpperCase(), c);
  }

  const orderById = new Map<string, Order>();
  const orderNumbers = new Set<string>();
  for (const o of db.orders) {
    orderById.set(o.id, o);
    orderNumbers.add(o.orderNumber);
  }

  const reviewedKeys = new Set<string>();
  const reviewsByProductId = new Map<string, Review[]>();
  for (const r of db.reviews) {
    reviewedKeys.add(`${r.userId}:${r.orderId}:${r.productId}`);
    let list = reviewsByProductId.get(r.productId);
    if (!list) {
      list = [];
      reviewsByProductId.set(r.productId, list);
    }
    list.push(r);
  }

  return {
    version,
    userById,
    userByEmail,
    categoryById,
    productById,
    variantById,
    couponById,
    couponByCode,
    orderById,
    orderNumbers,
    reviewedKeys,
    reviewsByProductId,
  };
}

function sortByIsoDesc<T>(items: T[], getIso: (item: T) => string): T[] {
  const stamped = items.map((item) => {
    const t = new Date(getIso(item)).getTime();
    return { item, ts: Number.isFinite(t) ? t : 0 };
  });
  stamped.sort((a, b) => b.ts - a.ts);
  return stamped.map((entry) => entry.item);
}

export function createLocalRepository(storage: KeyValueStorage = AsyncStorage): CommerceRepository {
  const orderListeners = new Map<string, Set<(order: Order) => void>>();
  const notificationListeners = new Map<string, Set<(notification: AppNotification) => void>>();
  const loginFailures = new Map<string, { count: number; lockedUntil: number }>();

  let cachedDb: LocalStoreDatabase | null = null;
  let initPromise: Promise<LocalStoreDatabase> | null = null;
  let writeChain: Promise<void> = Promise.resolve();
  let dbVersion = 0;
  let cachedIndex: DbIndexes | null = null;

  function markMutated() {
    dbVersion += 1;
  }

  function getIndexes(db: LocalStoreDatabase): DbIndexes {
    if (!cachedIndex || cachedIndex.version !== dbVersion) {
      cachedIndex = buildIndexes(db, dbVersion);
    }
    return cachedIndex;
  }

  function emitOrderChange(order: Order) {
    const set = orderListeners.get(order.id);
    if (!set || set.size === 0) return;
    const snapshot: Order = {
      ...order,
      items: order.items.map((item) => ({ ...item })),
      payment: order.payment ? { ...order.payment } : order.payment,
    };
    for (const cb of Array.from(set)) {
      try {
        cb(snapshot);
      } catch {
        // Isolate listener exceptions
      }
    }
  }

  function emitNotification(notification: AppNotification) {
    const set = notificationListeners.get(notification.userId);
    if (!set || set.size === 0) return;
    const snapshot = { ...notification };
    for (const cb of Array.from(set)) {
      try {
        cb(snapshot);
      } catch {
        // Isolate listener exceptions
      }
    }
  }

  function pushNotification(db: LocalStoreDatabase, notification: AppNotification) {
    db.notifications.unshift(notification);
    if (db.notifications.length > MAX_NOTIFICATIONS) {
      db.notifications.length = MAX_NOTIFICATIONS;
    }
  }

  function runSerialized<T>(task: () => Promise<T>): Promise<T> {
    const next = writeChain.then(task, task);
    writeChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  async function persistDb(db: LocalStoreDatabase): Promise<void> {
    cachedDb = db;
    markMutated();
    try {
      await storage.setItem(STORE_DB_KEY, JSON.stringify(db));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }

  async function loadDbRaw(): Promise<LocalStoreDatabase> {
    if (cachedDb) return cachedDb;
    if (!initPromise) {
      initPromise = (async () => {
        try {
          const raw = await storage.getItem(STORE_DB_KEY);
          if (raw) {
            const parsed: unknown = JSON.parse(raw);
            const { db, shouldPersist } = hydrateSafeDb(parsed);
            cachedDb = db;
            markMutated();
            if (shouldPersist) {
              await persistDb(db);
            }
            return db;
          }
          const initial = makeInitialDb();
          cachedDb = initial;
          await persistDb(initial);
          return initial;
        } catch {
          const fallback = makeInitialDb();
          cachedDb = fallback;
          await persistDb(fallback);
          return fallback;
        } finally {
          initPromise = null;
        }
      })();
    }
    return initPromise;
  }

  function restoreOrderResources(db: LocalStoreDatabase, order: Order) {
    const idx = getIndexes(db);
    for (const item of order.items) {
      const match = idx.variantById.get(item.variantId);
      if (match) {
        match.variant.stock += item.quantity;
        match.product.soldCount = Math.max(0, match.product.soldCount - item.quantity);
      } else {
        const product = idx.productById.get(item.productId);
        if (product) {
          product.soldCount = Math.max(0, product.soldCount - item.quantity);
        }
      }
    }

    if (order.couponId) {
      const coupon = idx.couponById.get(order.couponId);
      if (coupon) {
        coupon.usedCount = Math.max(0, coupon.usedCount - 1);
      }
    }
  }

  function hasExpiredPendingOrders(db: LocalStoreDatabase): boolean {
    const now = Date.now();
    for (const order of db.orders) {
      if (
        order.status === 'pending_payment' &&
        order.payment?.status === 'pending' &&
        order.payment.expiresAt
      ) {
        const expMs = new Date(order.payment.expiresAt).getTime();
        if (Number.isFinite(expMs) && expMs <= now) {
          return true;
        }
      }
    }
    return false;
  }

  function releaseExpiredOrdersInMemory(
    db: LocalStoreDatabase
  ): { mutated: boolean; expiredOrders: Order[]; notifications: AppNotification[] } {
    const now = Date.now();
    let mutated = false;
    const expiredOrders: Order[] = [];
    const notifications: AppNotification[] = [];

    for (const order of db.orders) {
      if (
        order.status === 'pending_payment' &&
        order.payment?.status === 'pending' &&
        order.payment.expiresAt
      ) {
        const expMs = new Date(order.payment.expiresAt).getTime();
        if (Number.isFinite(expMs) && expMs <= now) {
          restoreOrderResources(db, order);
          const nowIso = new Date().toISOString();
          order.status = 'cancelled';
          order.cancelledAt = nowIso;
          order.cancelReason = 'หมดเวลาชำระเงิน PromptPay QR โดยอัตโนมัติ';
          order.payment.status = 'expired';

          const notif: AppNotification = {
            id: uid('notif'),
            userId: order.userId,
            title: 'ออเดอร์หมดเวลาชำระเงิน',
            body: `คำสั่งซื้อ ${order.orderNumber} ถูกยกเลิกอัตโนมัติและคืนสต็อกแล้ว`,
            type: 'payment',
            orderId: order.id,
            isRead: false,
            createdAt: nowIso,
          };
          pushNotification(db, notif);
          expiredOrders.push(order);
          notifications.push(notif);
          mutated = true;
        }
      }
    }
    return { mutated, expiredOrders, notifications };
  }

  async function loadDbForRead(): Promise<LocalStoreDatabase> {
    const db = await loadDbRaw();
    if (hasExpiredPendingOrders(db)) {
      await runSerialized(async () => {
        const current = await loadDbRaw();
        const { mutated, expiredOrders, notifications } = releaseExpiredOrdersInMemory(current);
        if (mutated) {
          await persistDb(current);
          for (const order of expiredOrders) emitOrderChange(order);
          for (const notif of notifications) emitNotification(notif);
        }
      });
    }
    return cachedDb ?? db;
  }

  async function withWriteDb<T>(
    fn: (db: LocalStoreDatabase) => Promise<T> | T
  ): Promise<T> {
    return runSerialized(async () => {
      const db = await loadDbRaw();
      const { mutated, expiredOrders, notifications } = releaseExpiredOrdersInMemory(db);
      if (mutated) {
        await persistDb(db);
        for (const order of expiredOrders) emitOrderChange(order);
        for (const notif of notifications) emitNotification(notif);
      }
      return fn(db);
    });
  }

  function getAuthenticatedUser(db: LocalStoreDatabase): LocalUserRecord | null {
    if (!db.currentUserId) return null;
    return getIndexes(db).userById.get(db.currentUserId) ?? null;
  }

  function isCurrentUserAdmin(db: LocalStoreDatabase): boolean {
    return getAuthenticatedUser(db)?.role === 'admin';
  }

  function requireAuthenticatedUser(db: LocalStoreDatabase, expectedUserId?: string): LocalUserRecord {
    const user = getAuthenticatedUser(db);
    if (!user) {
      throw new Error('กรุณาเข้าสู่ระบบก่อนทำรายการ');
    }
    if (expectedUserId !== undefined && user.id !== expectedUserId) {
      throw new Error('คุณไม่มีสิทธิ์ดำเนินการในบัญชีนี้');
    }
    return user;
  }

  function requireAdmin(db: LocalStoreDatabase): LocalUserRecord {
    const user = getAuthenticatedUser(db);
    if (!user || user.role !== 'admin') {
      throw new Error('ไม่มีสิทธิ์เข้าถึง — เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น');
    }
    return user;
  }

  function enrichProduct(db: LocalStoreDatabase, product: Product): Product {
    const cat = getIndexes(db).categoryById.get(product.categoryId);
    return {
      ...product,
      categorySlug: cat?.slug ?? product.categorySlug,
      categoryName: cat?.name ?? product.categoryName,
      images: [...product.images],
      variants: product.variants.map((v) => ({ ...v })),
    };
  }

  function decorateOrderWithReviews(db: LocalStoreDatabase, order: Order): Order {
    const { reviewedKeys } = getIndexes(db);
    return {
      ...order,
      shippingAddress: { ...order.shippingAddress },
      payment: order.payment ? { ...order.payment } : order.payment,
      items: order.items.map((item) => ({
        ...item,
        hasReviewed: reviewedKeys.has(`${order.userId}:${order.id}:${item.productId}`),
      })),
    };
  }

  async function cancelOrderInternal(
    db: LocalStoreDatabase,
    orderId: string,
    reason: string
  ): Promise<Order> {
    const currentUser = requireAuthenticatedUser(db);
    const order = getIndexes(db).orderById.get(orderId);
    if (!order) throw new Error('ไม่พบคำสั่งซื้อ');

    const isAdmin = currentUser.role === 'admin';
    if (!isAdmin && order.userId !== currentUser.id) {
      throw new Error('คุณไม่มีสิทธิ์ยกเลิกคำสั่งซื้อนี้');
    }

    if (order.status === 'cancelled') {
      return decorateOrderWithReviews(db, order);
    }

    if (order.status === 'delivered') {
      throw new Error('ไม่สามารถยกเลิกคำสั่งซื้อที่จัดส่งสำเร็จแล้วได้');
    }

    if (!isAdmin && !canCustomerCancelOrder(order.status, order.paymentMethod)) {
      throw new Error('ไม่สามารถยกเลิกออเดอร์ที่ชำระเงินแล้วหรืออยู่ระหว่างดำเนินการได้ กรุณาติดต่อร้านค้า');
    }

    const cleanReason = sanitizeText(reason, 300) || 'ยกเลิกคำสั่งซื้อ';

    restoreOrderResources(db, order);
    const nowIso = new Date().toISOString();
    order.status = 'cancelled';
    order.cancelledAt = nowIso;
    order.cancelReason = cleanReason;
    if (order.payment && order.payment.status !== 'succeeded') {
      order.payment.status = 'cancelled';
    }

    const notif: AppNotification = {
      id: uid('notif'),
      userId: order.userId,
      title: 'ยกเลิกคำสั่งซื้อเรียบร้อย',
      body: `ออเดอร์ ${order.orderNumber} ถูกยกเลิกและคืนสต็อกสินค้าแล้ว`,
      type: 'order',
      orderId: order.id,
      isRead: false,
      createdAt: nowIso,
    };
    pushNotification(db, notif);

    await persistDb(db);
    emitOrderChange(order);
    emitNotification(notif);
    return decorateOrderWithReviews(db, order);
  }

  return {
    async getCurrentUser() {
      const db = await loadDbForRead();
      const found = getAuthenticatedUser(db);
      return found ? stripPassword(found) : null;
    },

    async signIn(email, password) {
      return withWriteDb(async (db) => {
        const normalized = sanitizeText(email, 254).toLowerCase();
        if (!normalized || typeof password !== 'string' || !password) {
          throw new Error('กรุณากรอกอีเมลและรหัสผ่าน');
        }

        const now = Date.now();
        const failureState = loginFailures.get(normalized);
        if (failureState && failureState.lockedUntil > now) {
          const waitSec = Math.ceil((failureState.lockedUntil - now) / 1000);
          throw new Error(`ลองเข้าสู่ระบบผิดหลายครั้ง กรุณารออีก ${waitSec} วินาทีแล้วลองใหม่`);
        }

        const user = getIndexes(db).userByEmail.get(normalized);
        const passwordValid = user ? verifyPassword(password, user.passwordHash) : false;

        if (!user || !passwordValid) {
          const nextCount = (failureState?.count ?? 0) + 1;
          loginFailures.set(normalized, {
            count: nextCount,
            lockedUntil: nextCount >= MAX_LOGIN_FAILURES ? now + LOGIN_COOLDOWN_MS : 0,
          });
          throw new Error('อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
        }

        loginFailures.delete(normalized);
        db.currentUserId = user.id;
        await persistDb(db);
        return stripPassword(user);
      });
    },

    async signUp({ email, password, fullName, phone }) {
      return withWriteDb(async (db) => {
        const normalized = sanitizeText(email, 254).toLowerCase();
        if (!isValidEmail(normalized)) {
          throw new Error('รูปแบบอีเมลไม่ถูกต้อง');
        }

        const passCheck = validatePasswordStrength(password);
        if (!passCheck.valid) {
          throw new Error(passCheck.reason ?? 'รหัสผ่านไม่ถูกต้อง');
        }

        const cleanName = sanitizeText(fullName, 100);
        if (!cleanName) {
          throw new Error('กรุณากรอกชื่อ-นามสกุล');
        }

        const cleanPhone = sanitizeText(phone, 24);
        if (getIndexes(db).userByEmail.has(normalized)) {
          throw new Error('อีเมลนี้ถูกใช้งานแล้ว กรุณาเข้าสู่ระบบ');
        }

        const newUser: LocalUserRecord = {
          id: uid('user'),
          email: normalized,
          passwordHash: hashPassword(password),
          fullName: cleanName,
          phone: cleanPhone,
          avatarUrl: null,
          role: 'customer',
          createdAt: new Date().toISOString(),
        };
        db.users.push(newUser);
        db.currentUserId = newUser.id;
        await persistDb(db);
        return stripPassword(newUser);
      });
    },

    async signOut() {
      await withWriteDb(async (db) => {
        db.currentUserId = null;
        await persistDb(db);
      });
    },

    async resetPassword(email, newPassword) {
      await withWriteDb(async (db) => {
        const normalized = sanitizeText(email, 254).toLowerCase();
        if (!isValidEmail(normalized)) {
          throw new Error('รูปแบบอีเมลไม่ถูกต้อง');
        }

        if (!newPassword) {
          throw new Error('กรุณากำหนดรหัสผ่านใหม่');
        }
        const passCheck = validatePasswordStrength(newPassword);
        if (!passCheck.valid) {
          throw new Error(passCheck.reason ?? 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
        }

        const user = getIndexes(db).userByEmail.get(normalized);
        if (!user) {
          throw new Error('ไม่พบบัญชีที่ลงทะเบียนด้วยอีเมลนี้');
        }

        // Prevent unauthenticated self-service takeover of admin accounts
        if (user.role === 'admin' && db.currentUserId !== user.id) {
          throw new Error(
            'ไม่สามารถรีเซ็ตรหัสผ่านบัญชีผู้ดูแลระบบจากหน้านี้ได้ กรุณาเข้าสู่ระบบผู้ดูแลก่อน'
          );
        }

        user.passwordHash = hashPassword(newPassword);
        delete user.password;
        loginFailures.delete(normalized);

        // Force re-authentication if resetting the currently signed-in account
        if (db.currentUserId === user.id) {
          db.currentUserId = null;
        }
        await persistDb(db);
      });
    },

    async updateProfile({ fullName, phone }) {
      return withWriteDb(async (db) => {
        const user = requireAuthenticatedUser(db);
        const cleanName = sanitizeText(fullName, 100);
        if (!cleanName) {
          throw new Error('กรุณากรอกชื่อ-นามสกุล');
        }
        user.fullName = cleanName;
        user.phone = sanitizeText(phone, 24);
        await persistDb(db);
        return stripPassword(user);
      });
    },

    async getStoreSettings() {
      const db = await loadDbForRead();
      return { ...db.settings };
    },

    async getCategories() {
      const db = await loadDbForRead();
      return db.categories
        .filter((c) => c.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((c) => ({ ...c }));
    },

    async getBanners(includeInactive = false) {
      const db = await loadDbForRead();
      const allowInactive = Boolean(includeInactive) && isCurrentUserAdmin(db);
      return db.banners
        .filter((b) => allowInactive || b.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((b) => ({ ...b }));
    },

    async getProducts(filters?: ProductFilterParams) {
      const db = await loadDbForRead();
      const idx = getIndexes(db);
      const allowInactive = Boolean(filters?.includeInactive) && isCurrentUserAdmin(db);
      const q = filters?.query?.trim().toLowerCase() ?? '';
      const categorySlug = filters?.categorySlug ?? null;
      const minPrice = filters?.minPrice;
      const maxPrice = filters?.maxPrice;
      const size = filters?.size ?? null;
      const colorName = filters?.colorName ?? null;
      const inStockOnly = Boolean(filters?.inStockOnly);
      const flashSaleOnly = Boolean(filters?.flashSaleOnly);
      const featuredOnly = Boolean(filters?.featuredOnly);

      const list: Product[] = [];
      for (const p of db.products) {
        if (!allowInactive && !p.isActive) continue;
        if (flashSaleOnly && !p.isFlashSale) continue;
        if (featuredOnly && !p.isFeatured) continue;
        if (minPrice != null && p.basePrice < minPrice) continue;
        if (maxPrice != null && p.basePrice > maxPrice) continue;

        const cat = idx.categoryById.get(p.categoryId);
        const resolvedSlug = cat?.slug ?? p.categorySlug;
        const resolvedName = cat?.name ?? p.categoryName;

        if (categorySlug && resolvedSlug !== categorySlug) continue;

        if (q) {
          const matchesQuery =
            p.name.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            (resolvedName?.toLowerCase().includes(q) ?? false);
          if (!matchesQuery) continue;
        }

        if (size && !p.variants.some((v) => v.isActive && v.size === size)) continue;
        if (colorName && !p.variants.some((v) => v.isActive && v.colorName === colorName)) continue;
        if (inStockOnly && !p.variants.some((v) => v.isActive && v.stock > 0)) continue;

        list.push({
          ...p,
          categorySlug: resolvedSlug,
          categoryName: resolvedName,
          images: [...p.images],
          variants: p.variants.map((v) => ({ ...v })),
        });
      }

      const sort = filters?.sort ?? 'featured';
      if (sort === 'newest') {
        return sortByIsoDesc(list, (p) => p.createdAt);
      }

      list.sort((a, b) => {
        switch (sort) {
          case 'best_selling':
            return b.soldCount - a.soldCount;
          case 'price_asc':
            return a.basePrice - b.basePrice;
          case 'price_desc':
            return b.basePrice - a.basePrice;
          case 'featured':
          default:
            return Number(b.isFeatured) - Number(a.isFeatured) || b.soldCount - a.soldCount;
        }
      });

      return list;
    },

    async getProductById(productId) {
      const db = await loadDbForRead();
      const found = getIndexes(db).productById.get(productId);
      if (!found) return null;
      if (!found.isActive && !isCurrentUserAdmin(db)) return null;
      return enrichProduct(db, found);
    },

    async getCoupons(includeInactive = false) {
      const db = await loadDbForRead();
      const allowInactive = Boolean(includeInactive) && isCurrentUserAdmin(db);
      return db.coupons
        .filter((c) => allowInactive || c.isActive)
        .map((c) => ({ ...c }));
    },

    async findCouponByCode(code) {
      const db = await loadDbForRead();
      const upper = sanitizeText(code, 32).toUpperCase();
      if (!upper) return null;
      const found = getIndexes(db).couponByCode.get(upper);
      return found ? { ...found } : null;
    },

    async getWishlistIds(userId) {
      const db = await loadDbForRead();
      requireAuthenticatedUser(db, userId);
      return [...(db.wishlists[userId] ?? [])];
    },

    async toggleWishlist(userId, productId) {
      return withWriteDb(async (db) => {
        requireAuthenticatedUser(db, userId);
        const current = new Set(db.wishlists[userId] ?? []);
        if (current.has(productId)) {
          current.delete(productId);
        } else {
          if (!getIndexes(db).productById.has(productId)) {
            throw new Error('ไม่พบสินค้าที่ต้องการบันทึก');
          }
          current.add(productId);
        }
        const next = Array.from(current);
        db.wishlists[userId] = next;
        await persistDb(db);
        return [...next];
      });
    },

    async getAddresses(userId) {
      const db = await loadDbForRead();
      requireAuthenticatedUser(db, userId);
      return db.addresses
        .filter((a) => a.userId === userId)
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
        .map((a) => ({ ...a }));
    },

    async upsertAddress(userId, input) {
      return withWriteDb(async (db) => {
        requireAuthenticatedUser(db, userId);

        const recipientName = sanitizeText(input.recipientName, 100);
        const phone = sanitizeText(input.phone, 24);
        const addressLine = sanitizeText(input.addressLine, 240);
        const subdistrict = sanitizeText(input.subdistrict, 80);
        const district = sanitizeText(input.district, 80);
        const province = sanitizeText(input.province, 80);
        const postalCode = sanitizeText(input.postalCode, 10);

        if (!recipientName || !phone || !addressLine || !subdistrict || !district || !province) {
          throw new Error('กรุณากรอกข้อมูลที่อยู่จัดส่งให้ครบถ้วน');
        }
        if (!isValidThaiPostalCode(postalCode)) {
          throw new Error('รหัสไปรษณีย์ต้องเป็นตัวเลข 5 หลัก');
        }

        const existingForUser = db.addresses.filter((a) => a.userId === userId);
        const shouldBeDefault = Boolean(input.isDefault) || existingForUser.length === 0;

        if (shouldBeDefault) {
          for (const a of db.addresses) {
            if (a.userId === userId) a.isDefault = false;
          }
        }

        if (input.id) {
          const idx = db.addresses.findIndex((a) => a.id === input.id && a.userId === userId);
          if (idx >= 0) {
            db.addresses[idx] = {
              ...db.addresses[idx],
              recipientName,
              phone,
              addressLine,
              subdistrict,
              district,
              province,
              postalCode,
              isDefault: shouldBeDefault,
            };
            await persistDb(db);
            return { ...db.addresses[idx] };
          }
        }

        const created: Address = {
          id: uid('addr'),
          userId,
          recipientName,
          phone,
          addressLine,
          subdistrict,
          district,
          province,
          postalCode,
          isDefault: shouldBeDefault,
          createdAt: new Date().toISOString(),
        };
        db.addresses.unshift(created);
        await persistDb(db);
        return { ...created };
      });
    },

    async deleteAddress(userId, addressId) {
      await withWriteDb(async (db) => {
        requireAuthenticatedUser(db, userId);
        db.addresses = db.addresses.filter((a) => !(a.id === addressId && a.userId === userId));
        const remaining = db.addresses.filter((a) => a.userId === userId);
        if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
          remaining[0].isDefault = true;
        }
        await persistDb(db);
      });
    },

    async setDefaultAddress(userId, addressId) {
      await withWriteDb(async (db) => {
        requireAuthenticatedUser(db, userId);
        let found = false;
        for (const a of db.addresses) {
          if (a.userId === userId && a.id === addressId) {
            found = true;
            break;
          }
        }
        if (!found) {
          throw new Error('ไม่พบที่อยู่จัดส่งที่เลือก');
        }
        for (const a of db.addresses) {
          if (a.userId === userId) {
            a.isDefault = a.id === addressId;
          }
        }
        await persistDb(db);
      });
    },

    async createOrder(userId, input: CreateOrderInput) {
      return withWriteDb(async (db) => {
        const user = requireAuthenticatedUser(db, userId);

        if (!Array.isArray(input.items) || input.items.length === 0) {
          throw new Error('ไม่มีสินค้าในตะกร้า');
        }
        if (input.items.length > 100) {
          throw new Error('จำนวนรายการสินค้าในคำสั่งซื้อเกินกำหนด');
        }
        if (input.shippingMethod !== 'standard' && input.shippingMethod !== 'express') {
          throw new Error('รูปแบบการจัดส่งไม่ถูกต้อง');
        }
        if (input.paymentMethod !== 'promptpay' && input.paymentMethod !== 'cod') {
          throw new Error('รูปแบบการชำระเงินไม่ถูกต้อง');
        }

        const addr = input.shippingAddress;
        const sanitizedAddress = {
          recipientName: sanitizeText(addr?.recipientName, 100),
          phone: sanitizeText(addr?.phone, 24),
          addressLine: sanitizeText(addr?.addressLine, 240),
          subdistrict: sanitizeText(addr?.subdistrict, 80),
          district: sanitizeText(addr?.district, 80),
          province: sanitizeText(addr?.province, 80),
          postalCode: sanitizeText(addr?.postalCode, 10),
        };
        if (
          !sanitizedAddress.recipientName ||
          !sanitizedAddress.phone ||
          !sanitizedAddress.addressLine ||
          !sanitizedAddress.subdistrict ||
          !sanitizedAddress.district ||
          !sanitizedAddress.province ||
          !isValidThaiPostalCode(sanitizedAddress.postalCode)
        ) {
          throw new Error('ข้อมูลที่อยู่จัดส่งไม่ครบถ้วนหรือไม่ถูกต้อง');
        }

        const idx = getIndexes(db);

        // Aggregate duplicate variantId entries first to prevent split-item stock bypass
        const aggregatedQty = new Map<string, { productId: string; quantity: number }>();
        for (const reqItem of input.items) {
          if (
            !reqItem ||
            typeof reqItem.productId !== 'string' ||
            typeof reqItem.variantId !== 'string'
          ) {
            throw new Error('ข้อมูลสินค้าในตะกร้าไม่ถูกต้อง');
          }
          if (
            typeof reqItem.quantity !== 'number' ||
            !Number.isInteger(reqItem.quantity) ||
            reqItem.quantity <= 0 ||
            reqItem.quantity > 999
          ) {
            throw new Error('จำนวนสินค้าต้องเป็นจำนวนเต็มบวก');
          }

          const existing = aggregatedQty.get(reqItem.variantId);
          if (existing) {
            if (existing.productId !== reqItem.productId) {
              throw new Error('ข้อมูลตัวเลือกสินค้าไม่สอดคล้องกัน');
            }
            existing.quantity += reqItem.quantity;
          } else {
            aggregatedQty.set(reqItem.variantId, {
              productId: reqItem.productId,
              quantity: reqItem.quantity,
            });
          }
        }

        const resolvedItems: {
          product: Product;
          variant: ProductVariant;
          quantity: number;
        }[] = [];

        let subtotal = 0;
        for (const [variantId, { productId, quantity }] of aggregatedQty.entries()) {
          const match = idx.variantById.get(variantId);
          if (!match || match.product.id !== productId || !match.product.isActive) {
            throw new Error('พบสินค้าที่ไม่พร้อมจำหน่ายในตะกร้า');
          }
          if (!match.variant.isActive) {
            throw new Error('ไม่พบตัวเลือกสินค้าที่เลือก');
          }
          if (!Number.isFinite(match.variant.price) || match.variant.price < 0) {
            throw new Error('ราคาสินค้าไม่ถูกต้อง');
          }
          if (match.variant.stock < quantity) {
            throw new Error(
              `สินค้า "${match.product.name}" (${match.variant.colorName} / ${match.variant.size}) คงเหลือเพียง ${match.variant.stock} ชิ้น`
            );
          }
          subtotal = Math.round((subtotal + match.variant.price * quantity) * 100) / 100;
          resolvedItems.push({ product: match.product, variant: match.variant, quantity });
        }

        let discountAmount = 0;
        let appliedCoupon: Coupon | null = null;
        const cleanCouponCode = sanitizeText(input.couponCode ?? '', 32).toUpperCase();
        if (cleanCouponCode) {
          const found = idx.couponByCode.get(cleanCouponCode);
          const validation = validateCoupon(found, subtotal);
          if (!validation.valid || !found) {
            throw new Error(validation.reason ?? 'โค้ดส่วนลดไม่สามารถใช้งานได้');
          }
          appliedCoupon = found;
          discountAmount = validation.discountAmount;
        }

        const shippingFee = calculateShippingFee(subtotal, input.shippingMethod, db.settings);
        const totalAmount = Math.max(
          0,
          Math.round((subtotal - discountAmount + shippingFee) * 100) / 100
        );

        // Pre-validate PromptPay QR generation BEFORE mutating stock or coupon counts
        const isPromptPay = input.paymentMethod === 'promptpay';
        let qrPayload: string | null = null;
        if (isPromptPay) {
          const promptpayId = db.settings.promptpayId.trim();
          if (!promptpayId) {
            throw new Error('ร้านค้ายังไม่ได้ตั้งค่าเลขพร้อมเพย์ กรุณาตั้งค่าในหน้าหลังร้าน');
          }
          qrPayload = generatePromptPayPayload(promptpayId, totalAmount);
        }

        // All validations passed — perform atomic in-memory commit
        const orderId = uid('ord');
        const now = new Date();
        const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
          now.getDate()
        ).padStart(2, '0')}`;
        let orderNumber = '';
        for (let attempt = 0; attempt < 20; attempt += 1) {
          const candidate = `VL-${dateStamp}-${Math.floor(1000 + Math.random() * 9000)}`;
          if (!idx.orderNumbers.has(candidate)) {
            orderNumber = candidate;
            break;
          }
        }
        if (!orderNumber) {
          orderNumber = `VL-${dateStamp}-${uid('').slice(-6).toUpperCase()}`;
        }

        if (appliedCoupon) {
          appliedCoupon.usedCount += 1;
        }

        const orderItems = resolvedItems.map(({ product, variant, quantity }) => {
          variant.stock -= quantity;
          product.soldCount += quantity;
          return {
            id: uid('oi'),
            orderId,
            productId: product.id,
            variantId: variant.id,
            productName: product.name,
            variantLabel: `${variant.colorName} • ${variant.size}`,
            imageUrl: variant.imageUrl || product.images[0] || '',
            unitPrice: variant.price,
            quantity,
            lineTotal: Math.round(variant.price * quantity * 100) / 100,
            hasReviewed: false,
          };
        });

        const expiresAt = isPromptPay
          ? new Date(Date.now() + db.settings.promptpayExpiryMinutes * 60 * 1000).toISOString()
          : null;

        const payment: PaymentRecord = {
          id: uid('pay'),
          orderId,
          provider: isPromptPay ? 'promptpay' : 'cod',
          providerPaymentId: null,
          amount: totalAmount,
          currency: 'thb',
          status: 'pending',
          qrPayload,
          slipImageUrl: null,
          slipUploadedAt: null,
          slipRejectionReason: null,
          expiresAt,
          paidAt: null,
        };

        const order: Order = {
          id: orderId,
          orderNumber,
          userId,
          customerEmail: user.email,
          customerName: user.fullName,
          status: isPromptPay ? 'pending_payment' : 'confirmed',
          paymentMethod: input.paymentMethod,
          shippingMethod: input.shippingMethod,
          shippingAddress: sanitizedAddress,
          subtotal,
          discountAmount,
          shippingFee,
          totalAmount,
          couponId: appliedCoupon?.id ?? null,
          couponCode: appliedCoupon?.code ?? null,
          trackingCarrier: null,
          trackingNumber: null,
          note: sanitizeText(input.note ?? '', 400, { allowNewlines: true }) || null,
          paidAt: null,
          shippedAt: null,
          deliveredAt: null,
          cancelledAt: null,
          cancelReason: null,
          createdAt: now.toISOString(),
          items: orderItems,
          payment,
        };

        db.orders.unshift(order);

        const emittedNotifications: AppNotification[] = [];
        const buyerNotif: AppNotification = {
          id: uid('notif'),
          userId,
          title: isPromptPay ? 'สร้างคำสั่งซื้อสำเร็จ รอโอนเงิน' : 'ยืนยันคำสั่งซื้อ (COD) แล้ว',
          body: isPromptPay
            ? `ออเดอร์ ${orderNumber} กรุณาสแกน PromptPay QR และแนบสลิปภายใน ${db.settings.promptpayExpiryMinutes} นาที (ยอด ฿${totalAmount.toLocaleString('th-TH')})`
            : `ออเดอร์ ${orderNumber} ยืนยันแล้ว ยอดเก็บเงินปลายทาง ฿${totalAmount.toLocaleString('th-TH')}`,
          type: isPromptPay ? 'payment' : 'order',
          orderId,
          isRead: false,
          createdAt: now.toISOString(),
        };
        pushNotification(db, buyerNotif);
        emittedNotifications.push(buyerNotif);

        if (!isPromptPay) {
          for (const admin of db.users) {
            if (admin.role !== 'admin') continue;
            const adminNotif: AppNotification = {
              id: uid('notif'),
              userId: admin.id,
              title: 'มีออเดอร์ COD ใหม่',
              body: `ออเดอร์ ${orderNumber} ยอด ฿${totalAmount.toLocaleString('th-TH')} รอแพ็กสินค้า`,
              type: 'admin',
              orderId,
              isRead: false,
              createdAt: now.toISOString(),
            };
            pushNotification(db, adminNotif);
            emittedNotifications.push(adminNotif);
          }
        }

        await persistDb(db);
        for (const notif of emittedNotifications) emitNotification(notif);
        return decorateOrderWithReviews(db, order);
      });
    },

    async getOrders(userId) {
      const db = await loadDbForRead();
      const currentUser = requireAuthenticatedUser(db);
      if (currentUser.role !== 'admin' && currentUser.id !== userId) {
        throw new Error('คุณไม่มีสิทธิ์ดูคำสั่งซื้อของผู้ใช้อื่น');
      }
      const result: Order[] = [];
      for (const o of db.orders) {
        if (o.userId === userId) {
          result.push(decorateOrderWithReviews(db, o));
        }
      }
      return result;
    },

    async getOrderById(orderId) {
      const db = await loadDbForRead();
      const currentUser = getAuthenticatedUser(db);
      if (!currentUser) return null;
      const order = getIndexes(db).orderById.get(orderId);
      if (!order) return null;
      if (currentUser.role !== 'admin' && order.userId !== currentUser.id) {
        return null;
      }
      return decorateOrderWithReviews(db, order);
    },

    async cancelOrder(orderId, reason = 'ลูกค้าขอยกเลิกคำสั่งซื้อ') {
      return withWriteDb((db) => cancelOrderInternal(db, orderId, reason));
    },

    async getPromptPaySession(orderId): Promise<PromptPaySession> {
      return withWriteDb(async (db) => {
        const currentUser = requireAuthenticatedUser(db);
        const order = getIndexes(db).orderById.get(orderId);
        if (!order) throw new Error('ไม่พบคำสั่งซื้อ');
        if (currentUser.role !== 'admin' && order.userId !== currentUser.id) {
          throw new Error('คุณไม่มีสิทธิ์เข้าถึงคำสั่งซื้อนี้');
        }
        if (order.paymentMethod !== 'promptpay') {
          throw new Error('คำสั่งซื้อนี้ไม่ได้ใช้การชำระเงินแบบพร้อมเพย์');
        }
        if (order.status !== 'pending_payment') {
          throw new Error('ออเดอร์นี้ไม่ได้อยู่ในสถานะรอชำระเงิน');
        }

        const promptpayId = db.settings.promptpayId.trim();
        if (!promptpayId) {
          throw new Error('ร้านค้ายังไม่ได้ตั้งค่าเลขพร้อมเพย์ กรุณาตั้งค่าในหน้าหลังร้าน');
        }

        const expiresAt =
          order.payment?.expiresAt ??
          new Date(Date.now() + db.settings.promptpayExpiryMinutes * 60 * 1000).toISOString();
        const qrPayload = generatePromptPayPayload(promptpayId, order.totalAmount);

        if (!order.payment) {
          order.payment = {
            id: uid('pay'),
            orderId: order.id,
            provider: 'promptpay',
            amount: order.totalAmount,
            currency: 'thb',
            status: 'pending',
            qrPayload,
            expiresAt,
          };
        } else {
          order.payment.qrPayload = qrPayload;
        }
        await persistDb(db);

        return {
          qrPayload,
          promptpayId,
          promptpayAccountName: db.settings.promptpayAccountName || db.settings.storeName,
          bankName: db.settings.bankName,
          bankAccountNumber: db.settings.bankAccountNumber,
          bankAccountName: db.settings.bankAccountName,
          expiresAt,
          amount: order.totalAmount,
        };
      });
    },

    async submitPaymentSlip(orderId, slipImageUri) {
      return withWriteDb(async (db) => {
        const currentUser = requireAuthenticatedUser(db);
        const order = getIndexes(db).orderById.get(orderId);
        if (!order) throw new Error('ไม่พบคำสั่งซื้อ');
        if (order.userId !== currentUser.id) {
          throw new Error('คุณไม่มีสิทธิ์แนบสลิปสำหรับคำสั่งซื้อนี้');
        }
        if (order.paymentMethod !== 'promptpay') {
          throw new Error('คำสั่งซื้อนี้ไม่ได้ใช้การชำระเงินแบบพร้อมเพย์');
        }
        if (order.status !== 'pending_payment') {
          throw new Error('ออเดอร์นี้ไม่ได้อยู่ในสถานะรอชำระเงิน');
        }

        const safeSlipUri = assertSafeMediaUrl(slipImageUri, 'รูปสลิปโอนเงิน');

        const now = new Date().toISOString();
        order.status = 'verifying_slip';
        if (!order.payment) {
          order.payment = {
            id: uid('pay'),
            orderId: order.id,
            provider: 'promptpay',
            amount: order.totalAmount,
            currency: 'thb',
            status: 'verifying',
            slipImageUrl: safeSlipUri,
            slipUploadedAt: now,
            slipRejectionReason: null,
          };
        } else {
          order.payment.status = 'verifying';
          order.payment.slipImageUrl = safeSlipUri;
          order.payment.slipUploadedAt = now;
          order.payment.slipRejectionReason = null;
        }

        const emitted: AppNotification[] = [];
        const buyerNotif: AppNotification = {
          id: uid('notif'),
          userId: order.userId,
          title: 'ส่งสลิปโอนเงินแล้ว',
          body: `ได้รับสลิปของออเดอร์ ${order.orderNumber} แล้ว กำลังรอร้านค้าตรวจสอบยอด`,
          type: 'payment',
          orderId: order.id,
          isRead: false,
          createdAt: now,
        };
        pushNotification(db, buyerNotif);
        emitted.push(buyerNotif);

        for (const admin of db.users) {
          if (admin.role !== 'admin') continue;
          const adminNotif: AppNotification = {
            id: uid('notif'),
            userId: admin.id,
            title: 'มีสลิปโอนเงินใหม่รอตรวจสอบ',
            body: `ออเดอร์ ${order.orderNumber} ยอด ฿${order.totalAmount.toLocaleString('th-TH')} แนบสลิปแล้ว กดเพื่อตรวจสอบ`,
            type: 'admin',
            orderId: order.id,
            isRead: false,
            createdAt: now,
          };
          pushNotification(db, adminNotif);
          emitted.push(adminNotif);
        }

        await persistDb(db);
        emitOrderChange(order);
        for (const notif of emitted) emitNotification(notif);
        return decorateOrderWithReviews(db, order);
      });
    },

    async approvePaymentSlipAdmin(orderId) {
      return withWriteDb(async (db) => {
        requireAdmin(db);
        const order = getIndexes(db).orderById.get(orderId);
        if (!order) throw new Error('ไม่พบคำสั่งซื้อ');
        if (order.status !== 'verifying_slip') {
          throw new Error('ออเดอร์นี้ไม่ได้อยู่ในสถานะรอตรวจสอบสลิป');
        }

        const now = new Date().toISOString();
        order.status = 'paid';
        order.paidAt = now;
        if (order.payment) {
          order.payment.status = 'succeeded';
          order.payment.paidAt = now;
          order.payment.slipRejectionReason = null;
        }

        const notif: AppNotification = {
          id: uid('notif'),
          userId: order.userId,
          title: 'ยืนยันการชำระเงินแล้ว',
          body: `ออเดอร์ ${order.orderNumber} ยอด ฿${order.totalAmount.toLocaleString('th-TH')} ได้รับการยืนยันจากร้านค้าแล้ว กำลังเตรียมจัดส่ง`,
          type: 'payment',
          orderId: order.id,
          isRead: false,
          createdAt: now,
        };
        pushNotification(db, notif);

        await persistDb(db);
        emitOrderChange(order);
        emitNotification(notif);
        return decorateOrderWithReviews(db, order);
      });
    },

    async rejectPaymentSlipAdmin(orderId, reason) {
      return withWriteDb(async (db) => {
        requireAdmin(db);
        const order = getIndexes(db).orderById.get(orderId);
        if (!order) throw new Error('ไม่พบคำสั่งซื้อ');
        if (order.status !== 'verifying_slip') {
          throw new Error('ออเดอร์นี้ไม่ได้อยู่ในสถานะรอตรวจสอบสลิป');
        }

        const now = new Date().toISOString();
        const cleanReason =
          sanitizeText(reason, 300) || 'ยอดเงินหรือสลิปไม่ถูกต้อง กรุณาแนบสลิปใหม่อีกครั้ง';
        order.status = 'pending_payment';
        if (order.payment) {
          order.payment.status = 'pending';
          order.payment.slipRejectionReason = cleanReason;
          order.payment.expiresAt = new Date(
            Date.now() + db.settings.promptpayExpiryMinutes * 60 * 1000
          ).toISOString();
        }

        const notif: AppNotification = {
          id: uid('notif'),
          userId: order.userId,
          title: 'กรุณาแนบสลิปโอนเงินใหม่',
          body: `ออเดอร์ ${order.orderNumber}: ${cleanReason}`,
          type: 'payment',
          orderId: order.id,
          isRead: false,
          createdAt: now,
        };
        pushNotification(db, notif);

        await persistDb(db);
        emitOrderChange(order);
        emitNotification(notif);
        return decorateOrderWithReviews(db, order);
      });
    },

    subscribeToOrder(orderId, onChange) {
      let listeners = orderListeners.get(orderId);
      if (!listeners) {
        listeners = new Set();
        orderListeners.set(orderId, listeners);
      }
      listeners.add(onChange);
      return () => {
        const set = orderListeners.get(orderId);
        if (set) {
          set.delete(onChange);
          if (set.size === 0) {
            orderListeners.delete(orderId);
          }
        }
      };
    },

    async getProductReviews(productId) {
      const db = await loadDbForRead();
      const reviews = getIndexes(db).reviewsByProductId.get(productId) ?? [];
      return sortByIsoDesc(reviews, (r) => r.createdAt).map((r) => ({ ...r }));
    },

    async submitReview({ userId, orderId, productId, rating, comment }) {
      return withWriteDb(async (db) => {
        const user = requireAuthenticatedUser(db, userId);

        if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
          throw new Error('คะแนนต้องเป็นจำนวนเต็มระหว่าง 1 ถึง 5 ดาว');
        }

        const idx = getIndexes(db);
        const order = idx.orderById.get(orderId);
        if (
          !order ||
          order.userId !== userId ||
          order.status !== 'delivered' ||
          !order.items.some((item) => item.productId === productId)
        ) {
          throw new Error('รีวิวได้เฉพาะสินค้าในออเดอร์ที่ได้รับสินค้าแล้วเท่านั้น');
        }

        if (idx.reviewedKeys.has(`${userId}:${orderId}:${productId}`)) {
          throw new Error('คุณรีวิวสินค้าชิ้นนี้ไปแล้ว');
        }

        const review: Review = {
          id: uid('rev'),
          productId,
          orderId,
          userId,
          userName: user.fullName || 'ลูกค้า',
          rating,
          comment: sanitizeText(comment, 1500, { allowNewlines: true }),
          createdAt: new Date().toISOString(),
        };
        db.reviews.unshift(review);

        const product = idx.productById.get(productId);
        if (product) {
          const existingList = idx.reviewsByProductId.get(productId) ?? [];
          let sum = rating;
          for (const r of existingList) sum += r.rating;
          const count = existingList.length + 1;
          product.ratingAvg = Math.round((sum / count) * 100) / 100;
          product.ratingCount = count;
        }

        await persistDb(db);
        return { ...review };
      });
    },

    async getNotifications(userId) {
      const db = await loadDbForRead();
      requireAuthenticatedUser(db, userId);
      const list = db.notifications.filter((n) => n.userId === userId);
      return sortByIsoDesc(list, (n) => n.createdAt).map((n) => ({ ...n }));
    },

    async markNotificationRead(notificationId) {
      await withWriteDb(async (db) => {
        const currentUser = requireAuthenticatedUser(db);
        const item = db.notifications.find((n) => n.id === notificationId);
        if (item && item.userId === currentUser.id && !item.isRead) {
          item.isRead = true;
          await persistDb(db);
        }
      });
    },

    async markAllNotificationsRead(userId) {
      await withWriteDb(async (db) => {
        requireAuthenticatedUser(db, userId);
        let changed = false;
        for (const n of db.notifications) {
          if (n.userId === userId && !n.isRead) {
            n.isRead = true;
            changed = true;
          }
        }
        if (changed) {
          await persistDb(db);
        }
      });
    },

    subscribeToNotifications(userId, onNew) {
      let listeners = notificationListeners.get(userId);
      if (!listeners) {
        listeners = new Set();
        notificationListeners.set(userId, listeners);
      }
      listeners.add(onNew);
      return () => {
        const set = notificationListeners.get(userId);
        if (set) {
          set.delete(onNew);
          if (set.size === 0) {
            notificationListeners.delete(userId);
          }
        }
      };
    },

    async getAdminDashboardMetrics(): Promise<AdminDashboardMetrics> {
      const db = await loadDbForRead();
      requireAdmin(db);

      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

      let todayRevenue = 0;
      let monthRevenue = 0;
      let totalRevenue = 0;
      let pendingPaymentCount = 0;
      let verifyingSlipCount = 0;
      let toFulfillCount = 0;
      let shippedCount = 0;

      for (const o of db.orders) {
        const createdMs = new Date(o.createdAt).getTime();
        if (REVENUE_STATUSES.has(o.status)) {
          totalRevenue += o.totalAmount;
          if (createdMs >= startOfMonth) monthRevenue += o.totalAmount;
          if (createdMs >= startOfDay) todayRevenue += o.totalAmount;
        }
        if (o.status === 'pending_payment') pendingPaymentCount += 1;
        else if (o.status === 'verifying_slip') verifyingSlipCount += 1;
        else if (o.status === 'paid' || o.status === 'confirmed' || o.status === 'packing') {
          toFulfillCount += 1;
        } else if (o.status === 'shipped') {
          shippedCount += 1;
        }
      }

      let totalProducts = 0;
      const lowStockVariants: AdminDashboardMetrics['lowStockVariants'] = [];
      for (const p of db.products) {
        if (!p.isActive) continue;
        totalProducts += 1;
        for (const v of p.variants) {
          if (v.isActive && v.stock <= 5) {
            lowStockVariants.push({
              productId: p.id,
              productName: p.name,
              variantId: v.id,
              sku: v.sku,
              colorName: v.colorName,
              size: v.size,
              stock: v.stock,
              imageUrl: v.imageUrl || p.images[0] || null,
            });
          }
        }
      }
      lowStockVariants.sort((a, b) => a.stock - b.stock);

      return {
        todayRevenue,
        monthRevenue,
        totalRevenue,
        pendingPaymentCount,
        verifyingSlipCount,
        toFulfillCount,
        shippedCount,
        totalProducts,
        lowStockVariants,
      };
    },

    async getAllOrdersAdmin() {
      const db = await loadDbForRead();
      requireAdmin(db);
      return sortByIsoDesc(db.orders, (o) => o.createdAt).map((o) =>
        decorateOrderWithReviews(db, o)
      );
    },

    async updateOrderStatusAdmin({ orderId, status, trackingCarrier, trackingNumber }) {
      return withWriteDb(async (db) => {
        requireAdmin(db);

        if (!VALID_ORDER_STATUSES.has(status)) {
          throw new Error('สถานะคำสั่งซื้อไม่ถูกต้อง');
        }

        if (status === 'cancelled') {
          return cancelOrderInternal(db, orderId, 'ร้านค้ายกเลิกคำสั่งซื้อ');
        }

        const order = getIndexes(db).orderById.get(orderId);
        if (!order) throw new Error('ไม่พบคำสั่งซื้อ');

        if (order.status === 'cancelled') {
          throw new Error('ไม่สามารถเปลี่ยนสถานะคำสั่งซื้อที่ยกเลิกแล้วได้');
        }
        if (order.status === 'delivered' && status !== 'delivered') {
          throw new Error('ไม่สามารถย้อนสถานะคำสั่งซื้อที่จัดส่งสำเร็จแล้วได้');
        }

        const now = new Date().toISOString();
        order.status = status;
        const cleanCarrier = sanitizeText(trackingCarrier ?? '', 80);
        const cleanTracking = sanitizeText(trackingNumber ?? '', 80);
        if (cleanCarrier) order.trackingCarrier = cleanCarrier;
        if (cleanTracking) order.trackingNumber = cleanTracking;
        if (status === 'paid') {
          order.paidAt = order.paidAt ?? now;
          if (order.payment && order.payment.status !== 'succeeded') {
            order.payment.status = 'succeeded';
            order.payment.paidAt = order.payment.paidAt ?? now;
          }
        }
        if (status === 'shipped') order.shippedAt = order.shippedAt ?? now;
        if (status === 'delivered') {
          order.deliveredAt = order.deliveredAt ?? now;
          if (order.paymentMethod === 'cod' && order.payment) {
            order.payment.status = 'succeeded';
            order.payment.paidAt = now;
          }
        }

        let title = 'อัปเดตสถานะคำสั่งซื้อ';
        let body = `ออเดอร์ ${order.orderNumber} เปลี่ยนสถานะแล้ว`;
        if (status === 'packing') {
          title = 'ร้านค้ากำลังแพ็กสินค้า';
          body = `ออเดอร์ ${order.orderNumber} อยู่ระหว่างตรวจสอบคุณภาพและบรรจุพัสดุ`;
        } else if (status === 'shipped') {
          title = 'จัดส่งพัสดุแล้ว';
          body = `ออเดอร์ ${order.orderNumber} จัดส่งผ่าน ${order.trackingCarrier || 'ขนส่ง'} เลขพัสดุ ${order.trackingNumber || '-'}`;
        } else if (status === 'delivered') {
          title = 'จัดส่งสำเร็จ — รีวิวสินค้าได้เลย';
          body = `ออเดอร์ ${order.orderNumber} จัดส่งถึงแล้ว สามารถเขียนรีวิวให้ดาวสินค้าได้เลย`;
        }

        const notif: AppNotification = {
          id: uid('notif'),
          userId: order.userId,
          title,
          body,
          type: 'order',
          orderId: order.id,
          isRead: false,
          createdAt: now,
        };
        pushNotification(db, notif);

        await persistDb(db);
        emitOrderChange(order);
        emitNotification(notif);
        return decorateOrderWithReviews(db, order);
      });
    },

    async upsertProductAdmin(input: ProductUpsertInput) {
      return withWriteDb(async (db) => {
        requireAdmin(db);

        const cleanName = sanitizeText(input.name, 200);
        if (!cleanName) {
          throw new Error('กรุณากรอกชื่อสินค้า');
        }
        if (!Number.isFinite(input.basePrice) || input.basePrice <= 0) {
          throw new Error('ราคาสินค้าต้องมากกว่า 0');
        }
        if (
          input.compareAtPrice != null &&
          (!Number.isFinite(input.compareAtPrice) || input.compareAtPrice < 0)
        ) {
          throw new Error('ราคาเปรียบเทียบไม่ถูกต้อง');
        }
        if (!Array.isArray(input.variants) || input.variants.length === 0) {
          throw new Error('กรุณาระบุตัวเลือกสินค้าอย่างน้อย 1 รายการ');
        }

        const idx = getIndexes(db);
        if (!idx.categoryById.has(input.categoryId)) {
          throw new Error('ไม่พบหมวดหมู่สินค้าที่เลือก');
        }

        const safeImages = (input.images ?? [])
          .map((uri) => uri.trim())
          .filter(Boolean)
          .map((uri) => assertSafeMediaUrl(uri, 'URL รูปภาพสินค้า'));

        const productId = input.id || uid('prod');
        const existingIdx = db.products.findIndex((p) => p.id === productId);
        const existing = existingIdx >= 0 ? db.products[existingIdx] : null;

        const seenSkus = new Set<string>();
        const cleanVariants: ProductVariant[] = input.variants.map((v) => {
          if (!Number.isFinite(v.price) || v.price <= 0) {
            throw new Error('ราคาของตัวเลือกสินค้าต้องมากกว่า 0');
          }
          if (!Number.isFinite(v.stock) || v.stock < 0) {
            throw new Error('จำนวนสต็อกสินค้าต้องไม่ติดลบ');
          }
          const cleanSku = (sanitizeText(v.sku, 60) || uid('SKU')).toUpperCase();
          if (seenSkus.has(cleanSku)) {
            throw new Error(`รหัส SKU "${cleanSku}" ซ้ำกันในสินค้านี้`);
          }
          seenSkus.add(cleanSku);

          const rawVarImage = v.imageUrl?.trim();
          const safeVarImage = rawVarImage
            ? assertSafeMediaUrl(rawVarImage, 'URL รูปภาพตัวเลือกสินค้า')
            : null;

          return {
            id: v.id || uid('var'),
            productId,
            sku: cleanSku,
            colorName: sanitizeText(v.colorName, 60) || 'มาตรฐาน',
            colorHex: isValidHexColor(v.colorHex ?? '') ? v.colorHex.trim() : '#141413',
            size: sanitizeText(v.size, 40) || 'One Size',
            price: Math.round(v.price * 100) / 100,
            stock: Math.max(0, Math.floor(v.stock)),
            imageUrl: safeVarImage,
            isActive: Boolean(v.isActive),
          };
        });

        const product: Product = {
          id: productId,
          categoryId: input.categoryId,
          name: cleanName,
          slug: sanitizeText(input.slug, 140) || slugify(cleanName),
          description: sanitizeText(input.description, 3000, { allowNewlines: true }),
          careInstructions: sanitizeText(input.careInstructions, 1000, { allowNewlines: true }),
          sizeGuideType: input.sizeGuideType,
          basePrice: Math.round(input.basePrice * 100) / 100,
          compareAtPrice:
            input.compareAtPrice != null ? Math.round(input.compareAtPrice * 100) / 100 : null,
          images: safeImages.length > 0 ? safeImages : [DEFAULT_FALLBACK_PRODUCT_IMAGE],
          isFeatured: Boolean(input.isFeatured),
          isFlashSale: Boolean(input.isFlashSale),
          flashSaleEndsAt: input.isFlashSale
            ? input.flashSaleEndsAt ?? new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString()
            : null,
          isActive: Boolean(input.isActive),
          soldCount: existing?.soldCount ?? 0,
          ratingAvg: existing?.ratingAvg ?? 0,
          ratingCount: existing?.ratingCount ?? 0,
          createdAt: existing?.createdAt ?? new Date().toISOString(),
          variants: cleanVariants,
        };

        if (existingIdx >= 0) {
          db.products[existingIdx] = product;
        } else {
          db.products.unshift(product);
        }

        await persistDb(db);
        return enrichProduct(db, product);
      });
    },

    async deleteProductAdmin(productId) {
      await withWriteDb(async (db) => {
        requireAdmin(db);
        const product = getIndexes(db).productById.get(productId);
        if (product) {
          product.isActive = false;
          await persistDb(db);
        }
      });
    },

    async uploadProductImage(localUri: string) {
      const db = await loadDbForRead();
      requireAdmin(db);
      return assertSafeMediaUrl(localUri, 'รูปภาพสินค้า');
    },

    async upsertCouponAdmin(input) {
      return withWriteDb(async (db) => {
        requireAdmin(db);

        const code = sanitizeText(input.code, 32).toUpperCase();
        if (!/^[A-Z0-9_-]{2,32}$/.test(code)) {
          throw new Error('โค้ดส่วนลดต้องเป็นตัวอักษรภาษาอังกฤษหรือตัวเลข 2–32 ตัว');
        }
        const title = sanitizeText(input.title, 160);
        if (!title) {
          throw new Error('กรุณากรอกคำอธิบายคูปอง');
        }
        if (input.discountType !== 'percent' && input.discountType !== 'fixed') {
          throw new Error('ประเภทส่วนลดไม่ถูกต้อง');
        }
        if (!Number.isFinite(input.discountValue) || input.discountValue <= 0) {
          throw new Error('มูลค่าส่วนลดต้องมากกว่า 0');
        }
        if (input.discountType === 'percent' && input.discountValue > 100) {
          throw new Error('ส่วนลดเปอร์เซ็นต์ต้องไม่เกิน 100%');
        }
        if (!Number.isFinite(input.minSpend) || input.minSpend < 0) {
          throw new Error('ยอดสั่งซื้อขั้นต่ำต้องไม่ติดลบ');
        }
        if (
          input.maxDiscount != null &&
          (!Number.isFinite(input.maxDiscount) || input.maxDiscount <= 0)
        ) {
          throw new Error('ส่วนลดสูงสุดต้องมากกว่า 0');
        }
        if (
          input.usageLimit != null &&
          (!Number.isInteger(input.usageLimit) || input.usageLimit <= 0)
        ) {
          throw new Error('จำนวนสิทธิ์ใช้งานต้องเป็นจำนวนเต็มมากกว่า 0');
        }

        const existingByCode = getIndexes(db).couponByCode.get(code);
        if (existingByCode && existingByCode.id !== input.id) {
          throw new Error(`โค้ดส่วนลด "${code}" มีอยู่แล้ว`);
        }

        if (input.id) {
          const idx = db.coupons.findIndex((c) => c.id === input.id);
          if (idx >= 0) {
            db.coupons[idx] = {
              ...db.coupons[idx],
              code,
              title,
              discountType: input.discountType,
              discountValue: input.discountValue,
              minSpend: input.minSpend,
              maxDiscount: input.maxDiscount ?? null,
              usageLimit: input.usageLimit ?? null,
              expiresAt: input.expiresAt ?? null,
              isActive: Boolean(input.isActive),
            };
            await persistDb(db);
            return { ...db.coupons[idx] };
          }
        }

        const created: Coupon = {
          id: uid('cpn'),
          code,
          title,
          discountType: input.discountType,
          discountValue: input.discountValue,
          minSpend: input.minSpend,
          maxDiscount: input.maxDiscount ?? null,
          usageLimit: input.usageLimit ?? null,
          usedCount: 0,
          expiresAt: input.expiresAt ?? null,
          isActive: Boolean(input.isActive),
        };
        db.coupons.unshift(created);
        await persistDb(db);
        return { ...created };
      });
    },

    async deleteCouponAdmin(couponId) {
      await withWriteDb(async (db) => {
        requireAdmin(db);
        db.coupons = db.coupons.filter((c) => c.id !== couponId);
        await persistDb(db);
      });
    },

    async upsertBannerAdmin(input) {
      return withWriteDb(async (db) => {
        requireAdmin(db);

        const title = sanitizeText(input.title, 120, { allowNewlines: true });
        if (!title) {
          throw new Error('กรุณากรอกหัวข้อแบนเนอร์');
        }
        const safeImageUrl = assertSafeMediaUrl(input.imageUrl, 'URL รูปแบนเนอร์');
        const subtitle = sanitizeText(input.subtitle, 240);
        const badgeText = sanitizeText(input.badgeText, 40) || 'PROMO';
        const sortOrder = Math.floor(sanitizeNumber(input.sortOrder, db.banners.length + 1, 0, 9999));

        if (input.id) {
          const idx = db.banners.findIndex((b) => b.id === input.id);
          if (idx >= 0) {
            db.banners[idx] = {
              ...db.banners[idx],
              title,
              subtitle,
              badgeText,
              imageUrl: safeImageUrl,
              targetCategorySlug: input.targetCategorySlug ?? null,
              targetProductId: input.targetProductId ?? null,
              sortOrder,
              isActive: Boolean(input.isActive),
            };
            await persistDb(db);
            return { ...db.banners[idx] };
          }
        }

        const created: Banner = {
          id: uid('ban'),
          title,
          subtitle,
          badgeText,
          imageUrl: safeImageUrl,
          targetCategorySlug: input.targetCategorySlug ?? null,
          targetProductId: input.targetProductId ?? null,
          sortOrder,
          isActive: Boolean(input.isActive),
        };
        db.banners.push(created);
        await persistDb(db);
        return { ...created };
      });
    },

    async deleteBannerAdmin(bannerId) {
      await withWriteDb(async (db) => {
        requireAdmin(db);
        db.banners = db.banners.filter((b) => b.id !== bannerId);
        await persistDb(db);
      });
    },

    async updateStoreSettingsAdmin(partial) {
      return withWriteDb(async (db) => {
        requireAdmin(db);

        const next: StoreSettings = { ...db.settings };

        if (partial.storeName !== undefined) {
          const name = sanitizeText(partial.storeName, 100);
          if (!name) throw new Error('กรุณากรอกชื่อร้านค้า');
          next.storeName = name;
        }
        if (partial.standardShippingFee !== undefined) {
          if (!Number.isFinite(partial.standardShippingFee) || partial.standardShippingFee < 0) {
            throw new Error('ค่าจัดส่งมาตรฐานไม่ถูกต้อง');
          }
          next.standardShippingFee = Math.round(partial.standardShippingFee);
        }
        if (partial.expressShippingFee !== undefined) {
          if (!Number.isFinite(partial.expressShippingFee) || partial.expressShippingFee < 0) {
            throw new Error('ค่าจัดส่งด่วนไม่ถูกต้อง');
          }
          next.expressShippingFee = Math.round(partial.expressShippingFee);
        }
        if (partial.freeShippingThreshold !== undefined) {
          if (!Number.isFinite(partial.freeShippingThreshold) || partial.freeShippingThreshold < 0) {
            throw new Error('ยอดส่งฟรีขั้นต่ำไม่ถูกต้อง');
          }
          next.freeShippingThreshold = Math.round(partial.freeShippingThreshold);
        }
        if (partial.promptpayExpiryMinutes !== undefined) {
          if (
            !Number.isFinite(partial.promptpayExpiryMinutes) ||
            partial.promptpayExpiryMinutes < 5 ||
            partial.promptpayExpiryMinutes > 60
          ) {
            throw new Error('อายุ PromptPay QR ต้องอยู่ระหว่าง 5 ถึง 60 นาที');
          }
          next.promptpayExpiryMinutes = Math.round(partial.promptpayExpiryMinutes);
        }
        if (partial.vatIncluded !== undefined) {
          next.vatIncluded = Boolean(partial.vatIncluded);
        }
        if (partial.promptpayId !== undefined) {
          const cleanId = sanitizeText(partial.promptpayId, 32);
          if (!cleanId) {
            throw new Error('กรุณากรอกเลขพร้อมเพย์ของร้าน');
          }
          // Validate EMVCo PromptPay target format
          formatPromptPayTarget(cleanId);
          next.promptpayId = cleanId;
        }
        if (partial.promptpayAccountName !== undefined) {
          next.promptpayAccountName = sanitizeText(partial.promptpayAccountName, 120);
        }
        if (partial.bankName !== undefined) {
          next.bankName = sanitizeText(partial.bankName, 100);
        }
        if (partial.bankAccountNumber !== undefined) {
          next.bankAccountNumber = sanitizeText(partial.bankAccountNumber, 40);
        }
        if (partial.bankAccountName !== undefined) {
          next.bankAccountName = sanitizeText(partial.bankAccountName, 120);
        }
        if (partial.contactLineUrl !== undefined) {
          const trimmed = partial.contactLineUrl.trim();
          next.contactLineUrl = trimmed
            ? assertSafeExternalUrl(trimmed, 'ลิงก์ LINE Official Account')
            : '';
        }
        if (partial.contactPhone !== undefined) {
          next.contactPhone = sanitizeText(partial.contactPhone, 30);
        }
        if (partial.contactEmail !== undefined) {
          const trimmed = sanitizeText(partial.contactEmail, 120);
          if (trimmed && !isValidEmail(trimmed)) {
            throw new Error('รูปแบบอีเมลติดต่อร้านค้าไม่ถูกต้อง');
          }
          next.contactEmail = trimmed;
        }

        db.settings = next;
        await persistDb(db);
        return { ...db.settings };
      });
    },
  };
}

export const localRepository: CommerceRepository = createLocalRepository(AsyncStorage);
