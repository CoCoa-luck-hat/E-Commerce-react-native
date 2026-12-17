import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type { CommerceRepository } from '../../services/repositories/types.ts';
import type { CartItem, Coupon, Product } from '../../types/commerce.ts';
import {
  calculateDiscountPercent,
  canCustomerCancelOrder,
  formatPromptPayDisplay,
  formatTHB,
  isValidThaiPhone,
  isValidThaiPostalCode,
} from '../format.ts';
import { calculateCheckoutSummary, calculateShippingFee, validateCoupon } from '../pricing.ts';
import {
  crc16CcittFalse,
  formatPromptPayTarget,
  generatePromptPayPayload,
  isValidPromptPayTarget,
  verifyPromptPayPayloadCrc,
} from '../promptpay.ts';
import {
  assertSafeExternalUrl,
  assertSafeMediaUrl,
  constantTimeEqual,
  hashPassword,
  isPasswordHash,
  isSafeExternalUrl,
  isSafeMediaUrl,
  sanitizeText,
  sha256Hex,
  validatePasswordStrength,
  verifyPassword,
} from '../security.ts';

// Resolve Expo `@/*` path aliases and mock native AsyncStorage so we can integration-test
// `local-repository.ts` and `cart-sync.ts` directly inside Node's built-in test runner.
const __filename = fileURLToPath(import.meta.url);
const srcRoot = path.resolve(path.dirname(__filename), '../..');
const repoRoot = path.resolve(srcRoot, '..');

function resolveTsFile(basePath: string): string | null {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    path.join(basePath, 'index.ts'),
    path.join(basePath, 'index.tsx'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@react-native-async-storage/async-storage') {
      return {
        url: 'data:text/javascript,export default { async getItem() { return null; }, async setItem() {} };',
        shortCircuit: true,
      };
    }
    if (specifier.startsWith('@/')) {
      const target = resolveTsFile(path.join(srcRoot, specifier.slice(2)));
      if (target) {
        return { url: pathToFileURL(target).href, shortCircuit: true };
      }
    }
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file:') &&
      !path.extname(specifier)
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = resolveTsFile(path.resolve(parentDir, specifier));
      if (target) {
        return { url: pathToFileURL(target).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

const { reconcileCartWithCatalog, sanitizeCartItems } = await import('../cart-sync.ts');
const { createLocalRepository, STORE_DB_KEY } = await import(
  '../../services/repositories/local-repository.ts'
);

interface MemoryStorage {
  map: Map<string, string>;
  writeOrder: string[];
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

function createMemoryStorage(initial?: Record<string, string>, delayMs = 0): MemoryStorage {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  const writeOrder: string[] = [];
  return {
    map,
    writeOrder,
    async getItem(key: string) {
      if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
      return map.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
      writeOrder.push(key);
      map.set(key, value);
    },
  };
}

const sampleAddress = {
  recipientName: 'สมหญิง ใจดี',
  phone: '0891234567',
  addressLine: '99/1 ถนนสุขุมวิท',
  subdistrict: 'คลองเตย',
  district: 'คลองเตย',
  province: 'กรุงเทพมหานคร',
  postalCode: '10110',
};

const baseSettings = {
  standardShippingFee: 40,
  expressShippingFee: 70,
  freeShippingThreshold: 1000,
};

const samplePercentCoupon: Coupon = {
  id: 'cpn-1',
  code: 'WELCOME10',
  title: '10% off up to 300',
  discountType: 'percent',
  discountValue: 10,
  minSpend: 500,
  maxDiscount: 300,
  usageLimit: 100,
  usedCount: 5,
  expiresAt: '2099-01-01T00:00:00.000Z',
  isActive: true,
};

describe('pricing & coupon calculations', () => {
  it('charges standard shipping below threshold and grants free shipping at threshold', () => {
    assert.equal(calculateShippingFee(999, 'standard', baseSettings), 40);
    assert.equal(calculateShippingFee(1000, 'standard', baseSettings), 0);
    assert.equal(calculateShippingFee(1500, 'express', baseSettings), 70);
  });

  it('validates percent coupon with minSpend and maxDiscount cap', () => {
    const tooLow = validateCoupon(samplePercentCoupon, 400);
    assert.equal(tooLow.valid, false);
    assert.equal(tooLow.discountAmount, 0);

    const normal = validateCoupon(samplePercentCoupon, 1200);
    assert.equal(normal.valid, true);
    assert.equal(normal.discountAmount, 120);

    const capped = validateCoupon(samplePercentCoupon, 5000);
    assert.equal(capped.valid, true);
    assert.equal(capped.discountAmount, 300);
  });

  it('rejects expired, exhausted, malformed, NaN, negative, and >100% coupons', () => {
    assert.equal(
      validateCoupon({ ...samplePercentCoupon, expiresAt: '2020-01-01T00:00:00.000Z' }, 2000).valid,
      false
    );
    assert.equal(
      validateCoupon({ ...samplePercentCoupon, expiresAt: 'not-a-date' }, 2000).valid,
      false
    );
    assert.equal(
      validateCoupon({ ...samplePercentCoupon, usageLimit: 5, usedCount: 5 }, 2000).valid,
      false
    );
    assert.equal(
      validateCoupon({ ...samplePercentCoupon, usageLimit: 0, usedCount: 0 }, 2000).valid,
      false
    );
    assert.equal(
      validateCoupon({ ...samplePercentCoupon, discountValue: 150 }, 2000).valid,
      false
    );
    assert.equal(
      validateCoupon({ ...samplePercentCoupon, discountValue: -10 }, 2000).valid,
      false
    );
    assert.equal(validateCoupon(samplePercentCoupon, Number.NaN).valid, false);
    assert.equal(validateCoupon(samplePercentCoupon, -500).valid, false);
    assert.equal(validateCoupon(samplePercentCoupon, Number.POSITIVE_INFINITY).valid, false);
  });

  it('guards shipping and checkout summary against NaN/negative inputs', () => {
    assert.equal(calculateShippingFee(Number.NaN, 'standard', baseSettings), 0);
    assert.equal(calculateShippingFee(-100, 'express', baseSettings), 0);

    const badSummary = calculateCheckoutSummary({
      subtotal: Number.NaN,
      shippingMethod: 'standard',
      settings: {
        standardShippingFee: Number.NaN,
        expressShippingFee: -50,
        freeShippingThreshold: Number.NaN,
      },
      coupon: samplePercentCoupon,
    });
    assert.equal(badSummary.subtotal, 0);
    assert.equal(badSummary.discountAmount, 0);
    assert.equal(badSummary.shippingFee, 0);
    assert.equal(badSummary.totalAmount, 0);
    assert.equal(badSummary.includedVatAmount, 0);
  });

  it('computes full checkout summary including VAT-included portion and free-shipping delta', () => {
    const res = calculateCheckoutSummary({
      subtotal: 800,
      shippingMethod: 'standard',
      settings: baseSettings,
      coupon: samplePercentCoupon,
    });
    assert.equal(res.discountAmount, 80);
    assert.equal(res.shippingFee, 40);
    assert.equal(res.totalAmount, 760);
    assert.equal(res.qualifiesForFreeShipping, false);
    assert.equal(res.amountUntilFreeShipping, 200);
    assert.ok(res.includedVatAmount > 49 && res.includedVatAmount < 50);
  });
});

describe('EMVCo Thai PromptPay QR payload generator & edge cases', () => {
  it('formats 10-digit mobile, +66 mobile, pre-normalized 0066, 13-digit National ID, and 15-digit e-Wallet', () => {
    assert.deepEqual(formatPromptPayTarget('081-987-6543'), {
      subTag: '01',
      formatted: '0066819876543',
    });
    assert.deepEqual(formatPromptPayTarget('+66 98-602-0470'), {
      subTag: '01',
      formatted: '0066986020470',
    });
    assert.deepEqual(formatPromptPayTarget('0066986020470'), {
      subTag: '01',
      formatted: '0066986020470',
    });
    assert.deepEqual(formatPromptPayTarget('1-1007-01234-56-7'), {
      subTag: '02',
      formatted: '1100701234567',
    });
    assert.deepEqual(formatPromptPayTarget('123456789012345'), {
      subTag: '03',
      formatted: '123456789012345',
    });
  });

  it('generates valid CRC-16/CCITT-FALSE checksum for store PromptPay, 13-digit ID, and decimal amounts', () => {
    assert.equal(crc16CcittFalse('123456789'), '29B1');

    const storePayload = generatePromptPayPayload('0986020470', 1490);
    assert.ok(storePayload.includes('A000000677010111'));
    assert.ok(storePayload.includes('0066986020470'));
    assert.ok(storePayload.includes('010212'));
    assert.ok(storePayload.includes('5303764'));
    assert.ok(storePayload.includes('54071490.00'));
    assert.equal(verifyPromptPayPayloadCrc(storePayload), true);
    assert.equal(formatPromptPayDisplay('0986020470'), '098-602-0470');

    const decimalPayload = generatePromptPayPayload('1100701234567', 19.99);
    assert.ok(decimalPayload.includes('02131100701234567'));
    assert.ok(decimalPayload.includes('540519.99'));
    assert.equal(verifyPromptPayPayloadCrc(decimalPayload), true);

    const staticPayload = generatePromptPayPayload('0986020470');
    assert.ok(staticPayload.includes('010211'));
    assert.ok(!staticPayload.includes('540'));
    assert.equal(verifyPromptPayPayloadCrc(staticPayload), true);

    // Sub-satang amount rounds to 0.00 and must NOT emit an invalid "54040.00" tag
    const subSatangPayload = generatePromptPayPayload('0986020470', 0.001);
    assert.ok(subSatangPayload.includes('010211'));
    assert.ok(!subSatangPayload.includes('54040.00'));
    assert.equal(verifyPromptPayPayloadCrc(subSatangPayload), true);
  });

  it('rejects invalid PromptPay targets, invalid amounts, and tampered CRCs', () => {
    assert.equal(isValidPromptPayTarget(''), false);
    assert.equal(isValidPromptPayTarget('abc'), false);
    assert.equal(isValidPromptPayTarget('12345'), false);
    assert.equal(isValidPromptPayTarget('0986020470abc'), false);
    assert.equal(isValidPromptPayTarget('0986020470'), true);

    assert.throws(() => generatePromptPayPayload('12345', 100));
    assert.throws(() => generatePromptPayPayload('0986020470', -10));
    assert.throws(() => generatePromptPayPayload('0986020470', Number.NaN));
    assert.throws(() => generatePromptPayPayload('0986020470', Number.POSITIVE_INFINITY));
    assert.throws(() => generatePromptPayPayload('0986020470', 1_000_000_000));

    const valid = generatePromptPayPayload('0986020470', 500);
    const tampered = `${valid.slice(0, -1)}${valid.endsWith('0') ? '1' : '0'}`;
    assert.equal(verifyPromptPayPayloadCrc(tampered), false);
    assert.equal(verifyPromptPayPayloadCrc('12345678'), false);
    assert.equal(verifyPromptPayPayloadCrc('0002010000ABCD'), false);
  });
});

describe('pure-JS cryptography, URL scheme validation & sanitization', () => {
  it('matches NIST / OpenSSL SHA-256 and PBKDF2-HMAC-SHA256 vectors', () => {
    assert.equal(
      sha256Hex(''),
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    assert.equal(
      sha256Hex('abc'),
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    assert.equal(
      sha256Hex('VELA STUDIO สวัสดี 2026'),
      crypto.createHash('sha256').update('VELA STUDIO สวัสดี 2026').digest('hex')
    );

    const h1 = hashPassword('secret123');
    const h2 = hashPassword('secret123');
    assert.ok(isPasswordHash(h1));
    assert.notEqual(h1, h2, 'random salt should produce unique hashes');
    assert.equal(verifyPassword('secret123', h1), true);
    assert.equal(verifyPassword('wrongpass', h1), false);
    assert.equal(verifyPassword('secret123', 'not-a-hash'), false);
    assert.equal(constantTimeEqual('abcdef', 'abcdef'), true);
    assert.equal(constantTimeEqual('abcdef', 'abcdeg'), false);
    assert.equal(constantTimeEqual('abc', 'abcd'), false);

    assert.equal(validatePasswordStrength('12345').valid, false);
    assert.equal(validatePasswordStrength('      ').valid, false);
    assert.equal(validatePasswordStrength('a'.repeat(129)).valid, false);
    assert.equal(validatePasswordStrength('validPass1').valid, true);
  });

  it('enforces URL scheme allowlists and blocks javascript:, vbscript:, SVG XSS, and control-char smuggling', () => {
    // External links (contactLineUrl)
    assert.equal(isSafeExternalUrl('https://line.me/R/ti/p/@velastudio'), true);
    assert.equal(isSafeExternalUrl('http://example.com/help'), true);
    assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
    assert.equal(isSafeExternalUrl('  JaVaScRiPt:alert(1)'), false);
    assert.equal(isSafeExternalUrl('java\nscript:alert(1)'), false);
    assert.equal(isSafeExternalUrl('vbscript:msgbox(1)'), false);
    assert.equal(isSafeExternalUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeExternalUrl('file:///etc/passwd'), false);
    assert.equal(isSafeExternalUrl('//evil.com/phish'), false);
    assert.throws(() => assertSafeExternalUrl('javascript:alert(1)'));

    // Media URLs (images, banners, slips)
    assert.equal(isSafeMediaUrl('https://images.unsplash.com/photo-1.jpg'), true);
    assert.equal(isSafeMediaUrl('http://localhost:8081/img.png'), true);
    assert.equal(isSafeMediaUrl('file:///var/mobile/slip.jpg'), true);
    assert.equal(isSafeMediaUrl('content://media/external/images/media/42'), true);
    assert.equal(isSafeMediaUrl('ph://CC95F08C-88C3-4012-9D6D-64A413D254B3/L0/001'), true);
    assert.equal(isSafeMediaUrl('blob:http://localhost:8081/550e8400-e29b-41d4-a716'), true);
    assert.equal(isSafeMediaUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='), true);
    assert.equal(isSafeMediaUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);

    // Blocked dangerous media schemes
    assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
    assert.equal(isSafeMediaUrl('data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Lz48L3N2Zz4='), false);
    assert.equal(isSafeMediaUrl('data:text/html;base64,PHNjcmlwdD4='), false);
    assert.equal(isSafeMediaUrl('vbscript:evil'), false);
    assert.throws(() => assertSafeMediaUrl('javascript:alert(1)'));

    assert.equal(sanitizeText('  hello\u0000\u0007world  ', 20), 'hello  world');
  });
});

describe('cart sanitization & live catalog maxStock sync', () => {
  const liveProducts: Product[] = [
    {
      id: 'p1',
      categoryId: 'cat-women',
      name: 'Updated Linen Shirt',
      slug: 'linen-shirt',
      description: '',
      careInstructions: '',
      sizeGuideType: 'tops',
      basePrice: 1390,
      compareAtPrice: 1690,
      images: ['https://example.com/new.jpg'],
      isFeatured: true,
      isFlashSale: false,
      isActive: true,
      soldCount: 0,
      ratingAvg: 0,
      ratingCount: 0,
      createdAt: '2026-12-01T00:00:00.000Z',
      variants: [
        {
          id: 'v1',
          productId: 'p1',
          sku: 'SKU-1',
          colorName: 'Ivory',
          colorHex: '#F3EFE6',
          size: 'M',
          price: 1390,
          stock: 2,
          isActive: true,
        },
        {
          id: 'v2-oos',
          productId: 'p1',
          sku: 'SKU-2',
          colorName: 'Black',
          colorHex: '#111111',
          size: 'L',
          price: 1390,
          stock: 0,
          isActive: true,
        },
      ],
    },
  ];

  it('drops corrupted persisted cart rows and deduplicates variantId', () => {
    const cleaned = sanitizeCartItems([
      null,
      { productId: 'p1', variantId: 'v1', unitPrice: -5, quantity: 1, maxStock: 5 },
      { productId: 'p1', variantId: 'v1', unitPrice: 100, quantity: Number.NaN, maxStock: 5 },
      {
        productId: 'p1',
        variantId: 'v1',
        productName: 'Shirt',
        variantLabel: 'Ivory • M',
        colorName: 'Ivory',
        colorHex: '#FFF',
        size: 'M',
        imageUrl: 'javascript:alert(1)',
        unitPrice: 1000,
        quantity: 2,
        maxStock: 5,
      },
      {
        productId: 'p1',
        variantId: 'v1',
        productName: 'Shirt',
        variantLabel: 'Ivory • M',
        colorName: 'Ivory',
        colorHex: '#FFF',
        size: 'M',
        imageUrl: 'https://example.com/a.jpg',
        unitPrice: 1000,
        quantity: 4,
        maxStock: 5,
      },
    ]);
    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0].quantity, 5, 'merged quantity capped at maxStock');
    assert.equal(cleaned[0].imageUrl, '', 'unsafe javascript imageUrl stripped');
  });

  it('clamps quantity to live stock, updates price/maxStock, removes OOS items, and clears dead coupons', () => {
    const staleCart: CartItem[] = [
      {
        productId: 'p1',
        variantId: 'v1',
        productName: 'Old Shirt',
        variantLabel: 'Ivory • M',
        colorName: 'Ivory',
        colorHex: '#F3EFE6',
        size: 'M',
        imageUrl: 'https://example.com/old.jpg',
        unitPrice: 1290,
        quantity: 5,
        maxStock: 10,
      },
      {
        productId: 'p1',
        variantId: 'v2-oos',
        productName: 'Old Shirt',
        variantLabel: 'Black • L',
        colorName: 'Black',
        colorHex: '#111111',
        size: 'L',
        imageUrl: 'https://example.com/old.jpg',
        unitPrice: 1290,
        quantity: 1,
        maxStock: 3,
      },
    ];

    const res = reconcileCartWithCatalog(
      staleCart,
      samplePercentCoupon,
      liveProducts,
      { ...samplePercentCoupon, isActive: false }
    );

    assert.equal(res.adjusted, true);
    assert.equal(res.removedCount, 1);
    assert.equal(res.clampedCount, 1);
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].quantity, 2);
    assert.equal(res.items[0].maxStock, 2);
    assert.equal(res.items[0].unitPrice, 1390);
    assert.equal(res.items[0].productName, 'Updated Linen Shirt');
    assert.equal(res.appliedCoupon, null);
  });
});

describe('local-repository security, authorization, concurrency & data integrity', () => {
  async function createCustomerAndRepo(): Promise<{
    repo: CommerceRepository;
    storage: MemoryStorage;
    customerId: string;
  }> {
    const storage = createMemoryStorage();
    const repo = createLocalRepository(storage);
    const customer = await repo.signUp({
      email: 'alice@example.com',
      password: 'Password123',
      fullName: 'Alice Tester',
      phone: '0891112222',
    });
    return { repo, storage, customerId: customer.id };
  }

  it('hashes passwords with salted PBKDF2-SHA256, preserves admin login, and migrates legacy plaintext DBs', async () => {
    const storage = createMemoryStorage();
    const repo = createLocalRepository(storage);

    // Owner login with backward-compatible credentials
    const admin = await repo.signIn('admin@velastudio.th', 'admin1234');
    assert.equal(admin.role, 'admin');
    assert.equal('password' in admin, false);
    assert.equal('passwordHash' in admin, false);

    // Raw storage must NOT contain plaintext 'admin1234' or customer password
    await repo.signOut();
    await repo.signUp({
      email: 'bob@example.com',
      password: 'SuperSecret99',
      fullName: 'Bob',
      phone: '0812345678',
    });
    const rawSaved = storage.map.get(STORE_DB_KEY) ?? '';
    assert.ok(!rawSaved.includes('admin1234'), 'admin plaintext password must never be persisted');
    assert.ok(!rawSaved.includes('SuperSecret99'), 'user plaintext password must never be persisted');
    assert.ok(rawSaved.includes('pbkdf2-sha256$v1$'));

    // Legacy plaintext DB auto-migration
    const legacyStorage = createMemoryStorage({
      [STORE_DB_KEY]: JSON.stringify({
        users: [
          {
            id: 'legacy-1',
            email: 'legacy@example.com',
            password: 'oldplainpassword',
            fullName: 'Legacy User',
            phone: '0890001111',
            role: 'customer',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        currentUserId: null,
      }),
    });
    const legacyRepo = createLocalRepository(legacyStorage);
    const signedIn = await legacyRepo.signIn('legacy@example.com', 'oldplainpassword');
    assert.equal(signedIn.id, 'legacy-1');
    const migratedRaw = legacyStorage.map.get(STORE_DB_KEY) ?? '';
    assert.ok(!migratedRaw.includes('oldplainpassword'), 'legacy password should be migrated away');
    assert.ok(migratedRaw.includes('pbkdf2-sha256$v1$'));
  });

  it('enforces real Admin authorization on ALL *Admin methods for unauthenticated and customer users', async () => {
    const storage = createMemoryStorage();
    const repo = createLocalRepository(storage);

    const runAllAdminCalls = async () => {
      await assert.rejects(() => repo.getAdminDashboardMetrics());
      await assert.rejects(() => repo.getAllOrdersAdmin());
      await assert.rejects(() => repo.approvePaymentSlipAdmin('ord-1'));
      await assert.rejects(() => repo.rejectPaymentSlipAdmin('ord-1', 'bad'));
      await assert.rejects(() =>
        repo.updateOrderStatusAdmin({ orderId: 'ord-1', status: 'shipped' })
      );
      await assert.rejects(() =>
        repo.upsertProductAdmin({
          categoryId: 'cat-women',
          name: 'Hack',
          slug: 'hack',
          description: '',
          careInstructions: '',
          sizeGuideType: 'tops',
          basePrice: 100,
          images: ['https://example.com/a.jpg'],
          isFeatured: false,
          isFlashSale: false,
          isActive: true,
          variants: [
            {
              sku: 'HACK-1',
              colorName: 'Red',
              colorHex: '#FF0000',
              size: 'M',
              price: 100,
              stock: 5,
              isActive: true,
            },
          ],
        })
      );
      await assert.rejects(() => repo.deleteProductAdmin('prod-01'));
      await assert.rejects(() => repo.uploadProductImage('https://example.com/a.jpg'));
      await assert.rejects(() =>
        repo.upsertCouponAdmin({
          code: 'FREE99',
          title: 'Hack',
          discountType: 'percent',
          discountValue: 99,
          minSpend: 0,
          isActive: true,
        })
      );
      await assert.rejects(() => repo.deleteCouponAdmin('cpn-welcome10'));
      await assert.rejects(() =>
        repo.upsertBannerAdmin({
          title: 'Hack',
          subtitle: '',
          badgeText: 'HACK',
          imageUrl: 'https://example.com/b.jpg',
          sortOrder: 1,
          isActive: true,
        })
      );
      await assert.rejects(() => repo.deleteBannerAdmin('ban-01'));
      await assert.rejects(() => repo.updateStoreSettingsAdmin({ promptpayId: '0811111111' }));
    };

    // Unauthenticated rejected
    await runAllAdminCalls();

    // Customer rejected
    await repo.signUp({
      email: 'cust@example.com',
      password: 'Password123',
      fullName: 'Normal Customer',
      phone: '0890000000',
    });
    await runAllAdminCalls();

    // Admin allowed
    await repo.signIn('admin@velastudio.th', 'admin1234');
    const metrics = await repo.getAdminDashboardMetrics();
    assert.ok(metrics.totalProducts > 0);
  });

  it('blocks unauthenticated admin password reset and hardens customer resetPassword', async () => {
    const { repo } = await createCustomerAndRepo();
    await repo.signOut();

    // Must NOT allow resetting admin password when not authenticated as that admin
    await assert.rejects(() => repo.resetPassword('admin@velastudio.th', 'hacked123'));

    // Admin original password must still work
    await repo.signIn('admin@velastudio.th', 'admin1234');
    await repo.signOut();

    // Rejects missing or weak password
    await assert.rejects(() => repo.resetPassword('alice@example.com'));
    await assert.rejects(() => repo.resetPassword('alice@example.com', '123'));

    // Customer reset works and invalidates old password
    await repo.resetPassword('alice@example.com', 'NewPass456');
    await assert.rejects(() => repo.signIn('alice@example.com', 'Password123'));
    const loggedIn = await repo.signIn('alice@example.com', 'NewPass456');
    assert.equal(loggedIn.email, 'alice@example.com');
  });

  it('blocks dangerous URL schemes in settings, banners, products, and payment slips', async () => {
    const storage = createMemoryStorage();
    const repo = createLocalRepository(storage);
    await repo.signIn('admin@velastudio.th', 'admin1234');

    await assert.rejects(() =>
      repo.updateStoreSettingsAdmin({ contactLineUrl: 'javascript:alert(1)' })
    );
    await assert.rejects(() =>
      repo.updateStoreSettingsAdmin({ promptpayId: 'invalid-id' })
    );
    await assert.rejects(() =>
      repo.upsertBannerAdmin({
        title: 'XSS',
        subtitle: '',
        badgeText: 'PROMO',
        imageUrl: 'javascript:alert(1)',
        sortOrder: 1,
        isActive: true,
      })
    );
    await assert.rejects(() =>
      repo.uploadProductImage('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')
    );

    const safeUpdated = await repo.updateStoreSettingsAdmin({
      contactLineUrl: 'https://line.me/R/ti/p/@velastudio',
      promptpayId: '0986020470',
    });
    assert.equal(safeUpdated.contactLineUrl, 'https://line.me/R/ti/p/@velastudio');

    // Customer slip upload blocks javascript: and allows file:/data:image/png
    const cust = await repo.signUp({
      email: 'slip@example.com',
      password: 'Password123',
      fullName: 'Slip User',
      phone: '0892223333',
    });
    const order = await repo.createOrder(cust.id, {
      items: [{ productId: 'prod-01', variantId: 'var-01-iv-s', quantity: 1 }],
      shippingAddress: sampleAddress,
      shippingMethod: 'standard',
      paymentMethod: 'promptpay',
    });
    await assert.rejects(() => repo.submitPaymentSlip(order.id, 'javascript:alert(1)'));
    const updatedOrder = await repo.submitPaymentSlip(
      order.id,
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='
    );
    assert.equal(updatedOrder.status, 'verifying_slip');
  });

  it('prevents split-item stock bypass, negative/NaN quantity tampering, and restores stock + coupon on cancel & expiry', async () => {
    const { repo, storage, customerId } = await createCustomerAndRepo();

    // var-09-br-os has stock = 2
    // Splitting 2 + 2 of the same variant must be aggregated and rejected (4 > 2)
    await assert.rejects(() =>
      repo.createOrder(customerId, {
        items: [
          { productId: 'prod-09', variantId: 'var-09-br-os', quantity: 2 },
          { productId: 'prod-09', variantId: 'var-09-br-os', quantity: 2 },
        ],
        shippingAddress: sampleAddress,
        shippingMethod: 'standard',
        paymentMethod: 'promptpay',
      })
    );

    // Negative / zero / NaN / float quantities rejected
    for (const badQty of [0, -2, Number.NaN, 1.5, Number.POSITIVE_INFINITY]) {
      await assert.rejects(() =>
        repo.createOrder(customerId, {
          items: [{ productId: 'prod-09', variantId: 'var-09-br-os', quantity: badQty }],
          shippingAddress: sampleAddress,
          shippingMethod: 'standard',
          paymentMethod: 'cod',
        })
      );
    }

    // Create order using coupon WELCOME10 and cancel it -> BOTH stock and coupon.usedCount must restore
    const beforeProd = await repo.getProductById('prod-09');
    const beforeStock = beforeProd!.variants.find((v) => v.id === 'var-09-br-os')!.stock;
    const beforeCoupon = await repo.findCouponByCode('WELCOME10');
    assert.equal(beforeCoupon!.usedCount, 0);

    const order = await repo.createOrder(customerId, {
      items: [{ productId: 'prod-09', variantId: 'var-09-br-os', quantity: 2 }],
      shippingAddress: sampleAddress,
      shippingMethod: 'standard',
      paymentMethod: 'promptpay',
      couponCode: 'WELCOME10',
    });

    const midProd = await repo.getProductById('prod-09');
    assert.equal(midProd!.variants.find((v) => v.id === 'var-09-br-os')!.stock, beforeStock - 2);
    assert.equal((await repo.findCouponByCode('WELCOME10'))!.usedCount, 1);

    await repo.cancelOrder(order.id);
    const afterProd = await repo.getProductById('prod-09');
    assert.equal(afterProd!.variants.find((v) => v.id === 'var-09-br-os')!.stock, beforeStock);
    assert.equal((await repo.findCouponByCode('WELCOME10'))!.usedCount, 0);

    // Expired order auto-release must ALSO restore both stock and coupon.usedCount
    const expOrder = await repo.createOrder(customerId, {
      items: [{ productId: 'prod-09', variantId: 'var-09-br-os', quantity: 1 }],
      shippingAddress: sampleAddress,
      shippingMethod: 'standard',
      paymentMethod: 'promptpay',
      couponCode: 'WELCOME10',
    });
    assert.equal((await repo.findCouponByCode('WELCOME10'))!.usedCount, 1);

    // Backdate expiresAt in stored DB and reload via a fresh repository instance
    const raw = JSON.parse(storage.map.get(STORE_DB_KEY)!);
    raw.orders[0].payment.expiresAt = '2020-01-01T00:00:00.000Z';
    storage.map.set(STORE_DB_KEY, JSON.stringify(raw));

    const reloadedRepo = createLocalRepository(storage);
    const expiredFetched = await reloadedRepo.getOrderById(expOrder.id);
    assert.equal(expiredFetched!.status, 'cancelled');
    assert.equal(expiredFetched!.payment!.status, 'expired');
    const restoredProd = await reloadedRepo.getProductById('prod-09');
    assert.equal(restoredProd!.variants.find((v) => v.id === 'var-09-br-os')!.stock, beforeStock);
    assert.equal((await reloadedRepo.findCouponByCode('WELCOME10'))!.usedCount, 0);
  });

  it('serializes concurrent writes so parallel checkout attempts cannot oversell stock or overuse a limited coupon', async () => {
    const storage = createMemoryStorage(undefined, 5);
    const repo = createLocalRepository(storage);

    // Admin creates a 1-use coupon
    await repo.signIn('admin@velastudio.th', 'admin1234');
    await repo.upsertCouponAdmin({
      code: 'ONCE1',
      title: '1-time coupon',
      discountType: 'fixed',
      discountValue: 100,
      minSpend: 500,
      usageLimit: 1,
      isActive: true,
    });

    const user = await repo.signUp({
      email: 'race@example.com',
      password: 'Password123',
      fullName: 'Race Tester',
      phone: '0894445555',
    });

    // var-09-br-os starts with stock = 2; fire two concurrent orders for quantity 2 + ONCE1
    const results = await Promise.allSettled([
      repo.createOrder(user.id, {
        items: [{ productId: 'prod-09', variantId: 'var-09-br-os', quantity: 2 }],
        shippingAddress: sampleAddress,
        shippingMethod: 'standard',
        paymentMethod: 'cod',
        couponCode: 'ONCE1',
      }),
      repo.createOrder(user.id, {
        items: [{ productId: 'prod-09', variantId: 'var-09-br-os', quantity: 2 }],
        shippingAddress: sampleAddress,
        shippingMethod: 'standard',
        paymentMethod: 'cod',
        couponCode: 'ONCE1',
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);

    const prod = await repo.getProductById('prod-09');
    assert.equal(prod!.variants.find((v) => v.id === 'var-09-br-os')!.stock, 0);
    assert.equal((await repo.findCouponByCode('ONCE1'))!.usedCount, 1);
  });

  it('prevents cross-user IDOR on orders/cancellations and enforces verified product-level reviews', async () => {
    const { repo, customerId: aliceId } = await createCustomerAndRepo();
    const aliceOrder = await repo.createOrder(aliceId, {
      items: [{ productId: 'prod-01', variantId: 'var-01-iv-s', quantity: 1 }],
      shippingAddress: sampleAddress,
      shippingMethod: 'standard',
      paymentMethod: 'cod',
    });

    // Sign up Bob and try to access or cancel Alice's order
    const bob = await repo.signUp({
      email: 'bob-idor@example.com',
      password: 'Password123',
      fullName: 'Bob',
      phone: '0896667777',
    });
    assert.equal(await repo.getOrderById(aliceOrder.id), null);
    await assert.rejects(() => repo.getOrders(aliceId));
    await assert.rejects(() => repo.cancelOrder(aliceOrder.id));
    await assert.rejects(() =>
      repo.submitReview({
        userId: bob.id,
        orderId: aliceOrder.id,
        productId: 'prod-01',
        rating: 5,
        comment: 'fake',
      })
    );

    // Admin delivers Alice's order
    await repo.signIn('admin@velastudio.th', 'admin1234');
    await repo.updateOrderStatusAdmin({ orderId: aliceOrder.id, status: 'delivered' });
    // Admin cannot revert delivered order back to packing
    await assert.rejects(() =>
      repo.updateOrderStatusAdmin({ orderId: aliceOrder.id, status: 'packing' })
    );

    // Alice signs back in: cannot review prod-02 (not in order) or out-of-range rating
    await repo.signIn('alice@example.com', 'Password123');
    await assert.rejects(() =>
      repo.submitReview({
        userId: aliceId,
        orderId: aliceOrder.id,
        productId: 'prod-02',
        rating: 5,
        comment: 'did not buy this',
      })
    );
    await assert.rejects(() =>
      repo.submitReview({
        userId: aliceId,
        orderId: aliceOrder.id,
        productId: 'prod-01',
        rating: 99,
        comment: 'bad rating',
      })
    );

    const rev = await repo.submitReview({
      userId: aliceId,
      orderId: aliceOrder.id,
      productId: 'prod-01',
      rating: 5,
      comment: 'เนื้อผ้าดีมาก',
    });
    assert.equal(rev.rating, 5);
  });

  it('recovers gracefully from corrupted AsyncStorage JSON and unsafe persisted URLs', async () => {
    const brokenJsonRepo = createLocalRepository(
      createMemoryStorage({ [STORE_DB_KEY]: '{not valid json!!!' })
    );
    const settings1 = await brokenJsonRepo.getStoreSettings();
    assert.equal(settings1.storeName, 'VELA STUDIO');
    assert.ok((await brokenJsonRepo.getProducts()).length > 0);

    const tamperedStorage = createMemoryStorage({
      [STORE_DB_KEY]: JSON.stringify({
        users: null,
        products: 'corrupted',
        settings: {
          storeName: 'VELA STUDIO',
          contactLineUrl: 'javascript:alert(document.cookie)',
          standardShippingFee: Number.NaN,
        },
        banners: [
          {
            id: 'b1',
            title: 'Bad',
            subtitle: '',
            badgeText: 'X',
            imageUrl: 'javascript:evil()',
            sortOrder: 1,
            isActive: true,
          },
        ],
      }),
    });
    const repairedRepo = createLocalRepository(tamperedStorage);
    const settings2 = await repairedRepo.getStoreSettings();
    assert.ok(isSafeExternalUrl(settings2.contactLineUrl));
    const banners = await repairedRepo.getBanners();
    assert.ok(isSafeMediaUrl(banners[0].imageUrl));
    // Owner account restored so admin can still log in
    const admin = await repairedRepo.signIn('admin@velastudio.th', 'admin1234');
    assert.equal(admin.role, 'admin');
  });

  it('cleans up order/notification listeners on unsubscribe and isolates throwing callbacks', async () => {
    const { repo, customerId } = await createCustomerAndRepo();
    const order = await repo.createOrder(customerId, {
      items: [{ productId: 'prod-01', variantId: 'var-01-iv-s', quantity: 1 }],
      shippingAddress: sampleAddress,
      shippingMethod: 'standard',
      paymentMethod: 'promptpay',
    });

    let healthyCalled = 0;
    const unsubBad = repo.subscribeToOrder(order.id, () => {
      throw new Error('listener boom');
    });
    const unsubGood = repo.subscribeToOrder(order.id, () => {
      healthyCalled += 1;
    });

    await repo.submitPaymentSlip(order.id, 'file:///tmp/slip.jpg');
    assert.equal(healthyCalled, 1);

    unsubBad();
    unsubGood();

    // Unsubscribed callbacks should not be called again
    await repo.signIn('admin@velastudio.th', 'admin1234');
    await repo.approvePaymentSlipAdmin(order.id);
    assert.equal(healthyCalled, 1);
  });
});

describe('Supabase SQL & Edge Function security hardening verification', () => {
  it('revokes PUBLIC/anon/authenticated EXECUTE on internal SECURITY DEFINER RPCs and hardens cancel_order_atomic', () => {
    const rpcSql = fs.readFileSync(
      path.join(repoRoot, 'supabase/migrations/20261217000003_rpc_functions.sql'),
      'utf8'
    );
    assert.match(
      rpcSql,
      /REVOKE ALL ON FUNCTION public\.mark_order_paid_from_stripe\(TEXT, TIMESTAMPTZ\) FROM PUBLIC, anon, authenticated;/
    );
    assert.match(
      rpcSql,
      /GRANT EXECUTE ON FUNCTION public\.mark_order_paid_from_stripe\(TEXT, TIMESTAMPTZ\) TO service_role;/
    );
    assert.match(
      rpcSql,
      /REVOKE ALL ON FUNCTION public\.release_expired_orders\(\) FROM PUBLIC, anon, authenticated;/
    );
    assert.match(
      rpcSql,
      /REVOKE ALL ON FUNCTION public\.cancel_order_atomic\(UUID, TEXT\) FROM PUBLIC, anon;/
    );
    assert.match(rpcSql, /v_jwt_role = 'service_role'/);
    assert.match(rpcSql, /SET used_count = GREATEST\(0, used_count - 1\)/);

    const rlsSql = fs.readFileSync(
      path.join(repoRoot, 'supabase/migrations/20261217000002_rls_and_storage.sql'),
      'utf8'
    );
    assert.match(rlsSql, /GRANT UPDATE \(is_read\) ON public\.notifications TO authenticated;/);
    assert.match(rlsSql, /GRANT UPDATE \(full_name, phone, avatar_url\) ON public\.profiles TO authenticated;/);

    const cronFn = fs.readFileSync(
      path.join(repoRoot, 'supabase/functions/expire-pending-orders/index.ts'),
      'utf8'
    );
    assert.match(cronFn, /if \(!cronSecret\)/, 'cron endpoint must fail closed if CRON_SECRET missing');
    assert.match(cronFn, /timingSafeEqual/);

    const webhookFn = fs.readFileSync(
      path.join(repoRoot, 'supabase/functions/stripe-webhook/index.ts'),
      'utf8'
    );
    assert.match(webhookFn, /v1Signatures\.some/);
    assert.match(webhookFn, /if \(error\)/);
  });
});

describe('Thai formatters and cancellation policy guards', () => {
  it('validates Thai phone numbers and 5-digit postal codes', () => {
    assert.equal(isValidThaiPhone('089-123-4567'), true);
    assert.equal(isValidThaiPhone('021234567'), true);
    assert.equal(isValidThaiPhone('12345'), false);

    assert.equal(isValidThaiPostalCode('10110'), true);
    assert.equal(isValidThaiPostalCode('1011'), false);
  });

  it('enforces customer self-cancellation strictly before payment or COD pre-pack', () => {
    assert.equal(canCustomerCancelOrder('pending_payment', 'promptpay'), true);
    assert.equal(canCustomerCancelOrder('verifying_slip', 'promptpay'), false);
    assert.equal(canCustomerCancelOrder('confirmed', 'cod'), true);
    assert.equal(canCustomerCancelOrder('paid', 'promptpay'), false);
    assert.equal(canCustomerCancelOrder('packing', 'cod'), false);
    assert.equal(canCustomerCancelOrder('shipped', 'promptpay'), false);
  });

  it('formats THB and discount percentage cleanly', () => {
    assert.equal(formatTHB(1290), '฿1,290');
    assert.equal(calculateDiscountPercent(1290, 1590), 19);
    assert.equal(calculateDiscountPercent(1290, 1290), null);
  });
});
