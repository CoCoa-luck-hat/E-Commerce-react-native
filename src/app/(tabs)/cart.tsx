import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  FadeOutLeft,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AnimatedProgressBar, ScalePressable } from '@/components/motion/MotionPrimitives';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { KeyboardScreen } from '@/components/ui/KeyboardScreen';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { useToastStore } from '@/stores/toast-store';
import type { Coupon } from '@/types/commerce';
import { formatTHB } from '@/utils/format';
import { calculateCheckoutSummary, validateCoupon } from '@/utils/pricing';

export default function CartScreen() {
  const colors = useTheme();
  const reduced = useReducedMotion();
  const user = useAuthStore((s) => s.user);
  const storeSettings = useAuthStore((s) => s.storeSettings);
  const items = useCartStore((s) => s.items);
  const appliedCoupon = useCartStore((s) => s.appliedCoupon);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const setAppliedCoupon = useCartStore((s) => s.setAppliedCoupon);
  const syncWithCatalog = useCartStore((s) => s.syncWithCatalog);
  const showToast = useToastStore((s) => s.show);

  const [couponInput, setCouponInput] = useState(appliedCoupon?.code ?? '');
  const [availableCoupons, setAvailableCoupons] = useState<Coupon[]>([]);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void syncWithCatalog().catch(() => {});
      void repository
        .getCoupons()
        .then((list) => {
          if (active) setAvailableCoupons(list);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [syncWithCatalog])
  );

  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const summary = calculateCheckoutSummary({
    subtotal,
    shippingMethod: 'standard',
    settings: storeSettings,
    coupon: appliedCoupon,
  });

  const freeShippingProgress =
    storeSettings.freeShippingThreshold > 0
      ? Math.min(1, subtotal / storeSettings.freeShippingThreshold)
      : 1;

  const handleApplyCouponCode = async (rawCode?: string) => {
    if (applyingCoupon) return;
    const code = (rawCode ?? couponInput).trim().toUpperCase();
    if (!code) return;
    setApplyingCoupon(true);
    try {
      const coupon = await repository.findCouponByCode(code);
      const result = validateCoupon(coupon, subtotal);
      if (!result.valid || !coupon) {
        showToast(result.reason ?? 'ไม่สามารถใช้โค้ดส่วนลดนี้ได้', 'warning');
        return;
      }
      setAppliedCoupon(coupon);
      setCouponInput(coupon.code);
      showToast(`ใช้โค้ด ${coupon.code} ลด ${formatTHB(result.discountAmount)} แล้ว`, 'success');
    } catch {
      showToast('ไม่สามารถตรวจสอบโค้ดส่วนลดได้ กรุณาลองใหม่', 'danger');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleCheckout = () => {
    if (!items.length) return;
    if (!user) {
      showToast('กรุณาเข้าสู่ระบบเพื่อดำเนินการชำระเงิน', 'default');
      router.push({ pathname: '/auth/login', params: { next: '/checkout' } });
      return;
    }
    router.push('/checkout');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <KeyboardScreen style={styles.container} keyboardVerticalOffset={0}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text style={[Typography.title, { color: colors.text }]}>ตะกร้าสินค้า</Text>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            {items.reduce((acc, i) => acc + i.quantity, 0)} ชิ้น
          </Text>
        </View>

        {items.length === 0 ? (
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="bag-outline"
              title="ตะกร้าของคุณยังว่างอยู่"
              description="เลือกชมคอลเลกชันแฟชั่นและไลฟ์สไตล์จาก VELA STUDIO แล้วหยิบชิ้นที่ชอบใส่ตะกร้าได้เลย"
              actionLabel="เริ่มช้อปปิ้ง"
              onAction={() => router.push('/(tabs)/catalog')}
            />
          </View>
        ) : (
          <>
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled">
              {/* Free Shipping Progress Banner */}
              {storeSettings.freeShippingThreshold > 0 ? (
                <View
                  style={[
                    styles.freeShipCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}>
                  <View style={styles.freeShipRow}>
                    <Ionicons
                      name={
                        summary.qualifiesForFreeShipping
                          ? 'checkmark-circle'
                          : 'car-outline'
                      }
                      size={18}
                      color={
                        summary.qualifiesForFreeShipping ? colors.success : colors.warmAccent
                      }
                    />
                    <Text style={[Typography.captionBold, styles.flex, { color: colors.text }]}>
                      {summary.qualifiesForFreeShipping
                        ? 'ยินดีด้วย! คุณได้รับสิทธิ์จัดส่งมาตรฐานฟรี'
                        : `ช้อปเพิ่มอีก ${formatTHB(summary.amountUntilFreeShipping)} รับสิทธิ์ส่งธรรมดาฟรี`}
                    </Text>
                  </View>
                  <AnimatedProgressBar
                    accessibilityLabel="ความคืบหน้าสิทธิ์ส่งฟรี"
                    progress={freeShippingProgress}
                    trackColor={colors.surfaceSubtle}
                    fillColor={
                      summary.qualifiesForFreeShipping ? colors.success : colors.warmAccent
                    }
                  />
                </View>
              ) : null}

              {/* Cart Items with Smooth Layout Exit & Reorder */}
              <View style={styles.itemList}>
                {items.map((item) => (
                  <Animated.View
                    key={item.variantId}
                    layout={
                      reduced
                        ? undefined
                        : LinearTransition.springify().damping(22).stiffness(220)
                    }
                    exiting={reduced ? undefined : FadeOutLeft.duration(220)}
                    style={[
                      styles.itemCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`ดูรายละเอียด ${item.productName}`}
                      onPress={() => router.push(`/product/${item.productId}`)}
                      style={WebPointerStyle}>
                      <Image
                        source={{ uri: item.imageUrl }}
                        style={[styles.itemImage, { backgroundColor: colors.imageCanvas }]}
                        contentFit="cover"
                      />
                    </Pressable>

                    <View style={styles.itemBody}>
                      <View style={styles.itemTop}>
                        <Text
                          style={[Typography.bodyBold, styles.flex, { color: colors.text }]}
                          numberOfLines={2}>
                          {item.productName}
                        </Text>
                        <ScalePressable
                          accessibilityRole="button"
                          accessibilityLabel={`ลบ ${item.productName} ออกจากตะกร้า`}
                          onPress={() => removeItem(item.variantId)}
                          haptic
                          pressScale={0.85}
                          hitSlop={10}>
                          <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                        </ScalePressable>
                      </View>

                      <View style={styles.variantRow}>
                        <View
                          style={[
                            styles.swatch,
                            { backgroundColor: item.colorHex, borderColor: colors.borderStrong },
                          ]}
                        />
                        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                          {item.variantLabel}
                        </Text>
                      </View>

                      <View style={styles.itemBottom}>
                        <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                          {formatTHB(item.unitPrice * item.quantity)}
                        </Text>

                        <View style={[styles.stepper, { borderColor: colors.border }]}>
                          <ScalePressable
                            accessibilityRole="button"
                            accessibilityLabel={`ลดจำนวน ${item.productName}`}
                            onPress={() => updateQuantity(item.variantId, item.quantity - 1)}
                            haptic
                            pressScale={0.88}
                            hoverLift={0}
                            style={styles.stepBtn}
                            hitSlop={8}>
                            <Ionicons name="remove" size={16} color={colors.text} />
                          </ScalePressable>
                          <Text
                            accessibilityLabel={`จำนวน ${item.quantity} ชิ้น`}
                            style={[
                              Typography.captionBold,
                              styles.stepQty,
                              styles.tabular,
                              { color: colors.text },
                            ]}>
                            {item.quantity}
                          </Text>
                          <ScalePressable
                            accessibilityRole="button"
                            accessibilityLabel={`เพิ่มจำนวน ${item.productName}`}
                            onPress={() => {
                              if (item.quantity >= item.maxStock) {
                                showToast(`สินค้าคงเหลือสูงสุด ${item.maxStock} ชิ้น`, 'warning');
                                return;
                              }
                              updateQuantity(item.variantId, item.quantity + 1);
                            }}
                            haptic
                            pressScale={0.88}
                            hoverLift={0}
                            style={styles.stepBtn}
                            hitSlop={8}>
                            <Ionicons
                              name="add"
                              size={16}
                              color={
                                item.quantity >= item.maxStock ? colors.textMuted : colors.text
                              }
                            />
                          </ScalePressable>
                        </View>
                      </View>
                    </View>
                  </Animated.View>
                ))}
              </View>

              {/* Coupon Box */}
              <View
                style={[
                  styles.sectionCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                <Text style={[Typography.captionBold, { color: colors.text }]}>โค้ดส่วนลด</Text>
                <View style={styles.couponInputRow}>
                  <TextInput
                    accessibilityLabel="กรอกโค้ดส่วนลด"
                    value={couponInput}
                    onChangeText={setCouponInput}
                    placeholder="กรอกโค้ด เช่น WELCOME10"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="characters"
                    returnKeyType="done"
                    onSubmitEditing={() => void handleApplyCouponCode()}
                    style={[
                      Typography.body,
                      styles.couponInput,
                      Platform.OS === 'web' && styles.webInput,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                  <Button
                    label="ใช้โค้ด"
                    size="sm"
                    loading={applyingCoupon}
                    onPress={() => void handleApplyCouponCode()}
                  />
                </View>

                {appliedCoupon && summary.discountAmount > 0 ? (
                  <View style={[styles.appliedPill, { backgroundColor: colors.successSoft }]}>
                    <Ionicons name="pricetag" size={14} color={colors.success} />
                    <Text style={[Typography.captionBold, styles.flex, { color: colors.success }]}>
                      ใช้โค้ด {appliedCoupon.code} ลดแล้ว {formatTHB(summary.discountAmount)}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`ยกเลิกโค้ดส่วนลด ${appliedCoupon.code}`}
                      onPress={() => {
                        setAppliedCoupon(null);
                        setCouponInput('');
                      }}
                      hitSlop={10}
                      style={WebPointerStyle}>
                      <Ionicons name="close" size={16} color={colors.success} />
                    </Pressable>
                  </View>
                ) : null}

                {availableCoupons.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.couponChips}>
                    {availableCoupons.map((c) => {
                      const active = appliedCoupon?.code === c.code;
                      return (
                        <ScalePressable
                          key={c.id}
                          accessibilityRole="button"
                          accessibilityLabel={`ใช้โค้ดส่วนลด ${c.code}`}
                          accessibilityState={{ selected: active }}
                          onPress={() => void handleApplyCouponCode(c.code)}
                          haptic
                          hoverLift={-1.5}
                          style={[
                            styles.couponChip,
                            {
                              borderColor: active ? colors.warmAccent : colors.borderStrong,
                              backgroundColor: active
                                ? colors.warmAccentSoft
                                : colors.surfaceSubtle,
                            },
                          ]}>
                          <Text
                            style={[
                              Typography.micro,
                              { color: active ? colors.warmAccent : colors.text },
                            ]}>
                            {c.code}
                          </Text>
                          <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                            {c.discountType === 'percent'
                              ? `ลด ${c.discountValue}%`
                              : `ลด ${formatTHB(c.discountValue)}`}
                          </Text>
                        </ScalePressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
              </View>

              {/* Price Summary */}
              <View
                style={[
                  styles.sectionCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                <View style={styles.summaryRow}>
                  <Text style={[Typography.body, { color: colors.textSecondary }]}>
                    ยอดรวมสินค้า
                  </Text>
                  <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                    {formatTHB(summary.subtotal)}
                  </Text>
                </View>

                {summary.discountAmount > 0 ? (
                  <View style={styles.summaryRow}>
                    <Text style={[Typography.body, { color: colors.success }]}>
                      ส่วนลดคูปอง ({appliedCoupon?.code})
                    </Text>
                    <Text style={[Typography.bodyBold, styles.tabular, { color: colors.success }]}>
                      -{formatTHB(summary.discountAmount)}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.summaryRow}>
                  <Text style={[Typography.body, { color: colors.textSecondary }]}>
                    ค่าจัดส่งมาตรฐาน (ประมาณการ)
                  </Text>
                  <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                    {summary.shippingFee === 0 ? 'ฟรี' : formatTHB(summary.shippingFee)}
                  </Text>
                </View>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <View style={styles.summaryRow}>
                  <View>
                    <Text style={[Typography.subtitle, { color: colors.text }]}>ยอดสุทธิ</Text>
                    <Text style={[Typography.micro, { color: colors.textMuted }]}>
                      ราคารวมภาษีมูลค่าเพิ่ม (VAT 7%) แล้ว
                    </Text>
                  </View>
                  <Text style={[Typography.title, styles.tabular, { color: colors.text }]}>
                    {formatTHB(summary.totalAmount)}
                  </Text>
                </View>
              </View>
            </ScrollView>

            {/* Sticky Checkout Footer */}
            <View
              style={[
                styles.footer,
                { backgroundColor: colors.surface, borderTopColor: colors.border },
              ]}>
              <View>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  ยอดรวมทั้งหมด
                </Text>
                <Text style={[Typography.subtitle, styles.tabular, { color: colors.text }]}>
                  {formatTHB(summary.totalAmount)}
                </Text>
              </View>
              <Button
                label={user ? 'ดำเนินการชำระเงิน' : 'เข้าสู่ระบบเพื่อชำระเงิน'}
                onPress={handleCheckout}
                style={styles.checkoutBtn}
              />
            </View>
          </>
        )}
      </KeyboardScreen>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    alignItems: 'center',
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.twoHalf,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  scrollContent: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.five,
  },
  freeShipCard: {
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.two,
  },
  freeShipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  itemList: {
    gap: Spacing.twoHalf,
  },
  itemCard: {
    flexDirection: 'row',
    padding: Spacing.twoHalf,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.twoHalf,
  },
  itemImage: {
    width: 84,
    height: 108,
    borderRadius: Radius.sm,
  },
  itemBody: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 6,
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swatch: {
    width: 11,
    height: 11,
    borderRadius: Radius.pill,
    borderWidth: 0.8,
  },
  itemBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.sm,
    height: 36,
  },
  stepBtn: {
    width: 36,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepQty: {
    minWidth: 28,
    textAlign: 'center',
  },
  sectionCard: {
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.twoHalf,
  },
  couponInputRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'center',
  },
  couponInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.twoHalf,
  },
  webInput: {
    outlineStyle: 'none' as never,
  },
  appliedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.twoHalf,
    paddingVertical: 8,
    borderRadius: Radius.sm,
  },
  couponChips: {
    gap: Spacing.two,
  },
  couponChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    borderWidth: 1,
    gap: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  divider: {
    height: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.twoHalf,
    borderTopWidth: 1,
  },
  checkoutBtn: {
    flex: 1,
    maxWidth: 240,
  },
  flex: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
