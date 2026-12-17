import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { KeyboardScreen } from '@/components/ui/KeyboardScreen';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { useToastStore } from '@/stores/toast-store';
import type { Address, PaymentMethod, ShippingMethod } from '@/types/commerce';
import { formatTHB } from '@/utils/format';
import { calculateCheckoutSummary } from '@/utils/pricing';

export default function CheckoutScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const storeSettings = useAuthStore((s) => s.storeSettings);
  const items = useCartStore((s) => s.items);
  const appliedCoupon = useCartStore((s) => s.appliedCoupon);
  const clearCart = useCartStore((s) => s.clearCart);
  const syncWithCatalog = useCartStore((s) => s.syncWithCatalog);
  const showToast = useToastStore((s) => s.show);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('standard');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('promptpay');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void syncWithCatalog().catch(() => {});
      if (!user) return;
      let active = true;
      void repository
        .getAddresses(user.id)
        .then((list) => {
          if (!active) return;
          setAddresses(list);
          setSelectedAddressId((prev) => {
            if (prev && list.some((a) => a.id === prev)) return prev;
            return list.find((a) => a.isDefault)?.id ?? list[0]?.id ?? null;
          });
        })
        .catch(() => {
          if (active) showToast('ไม่สามารถโหลดที่อยู่จัดส่งได้', 'warning');
        });
      return () => {
        active = false;
      };
    }, [showToast, syncWithCatalog, user])
  );

  if (!user) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="lock-closed-outline"
          title="กรุณาเข้าสู่ระบบก่อนชำระเงิน"
          description="สินค้าในตะกร้าของคุณยังคงอยู่ครบ เมื่อเข้าสู่ระบบเสร็จจะกลับมาหน้านี้ทันที"
          actionLabel="เข้าสู่ระบบ"
          onAction={() => router.replace({ pathname: '/auth/login', params: { next: '/checkout' } })}
        />
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="bag-outline"
          title="ไม่มีสินค้าในตะกร้า"
          actionLabel="เลือกช้อปสินค้า"
          onAction={() => router.replace('/(tabs)/catalog')}
        />
      </View>
    );
  }

  const selectedAddress = addresses.find((a) => a.id === selectedAddressId) ?? null;
  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const summary = calculateCheckoutSummary({
    subtotal,
    shippingMethod,
    settings: storeSettings,
    coupon: appliedCoupon,
  });

  const handlePlaceOrder = async () => {
    if (submitting) return;
    if (!selectedAddress) {
      showToast('กรุณาเพิ่มหรือเลือกที่อยู่จัดส่งก่อนยืนยัน', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const order = await repository.createOrder(user.id, {
        items: items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
        shippingAddress: {
          recipientName: selectedAddress.recipientName,
          phone: selectedAddress.phone,
          addressLine: selectedAddress.addressLine,
          subdistrict: selectedAddress.subdistrict,
          district: selectedAddress.district,
          province: selectedAddress.province,
          postalCode: selectedAddress.postalCode,
        },
        shippingMethod,
        paymentMethod,
        couponCode: appliedCoupon?.code ?? null,
        note,
      });

      await clearCart();

      if (paymentMethod === 'promptpay') {
        router.replace(`/payment/${order.id}`);
      } else {
        showToast('ยืนยันคำสั่งซื้อ (COD) เรียบร้อยแล้ว', 'success');
        router.replace(`/orders/${order.id}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถสร้างคำสั่งซื้อได้';
      showToast(msg, 'danger', 4000);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardScreen style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <View style={styles.innerWrap}>
          {/* 1. Shipping Address */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.cardHeader}>
              <Text style={[Typography.bodyBold, { color: colors.text }]}>ที่อยู่จัดส่ง</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="เพิ่มที่อยู่จัดส่งใหม่"
                onPress={() => router.push('/addresses/form')}
                hitSlop={10}
                style={WebPointerStyle}>
                <Text style={[Typography.captionBold, { color: colors.warmAccent }]}>
                  + เพิ่มที่อยู่ใหม่
                </Text>
              </Pressable>
            </View>

            {addresses.length === 0 ? (
              <Button
                label="เพิ่มที่อยู่จัดส่ง"
                variant="outline"
                onPress={() => router.push('/addresses/form')}
                fullWidth
              />
            ) : (
              <View style={styles.optionList}>
                {addresses.map((addr) => {
                  const selected = addr.id === selectedAddressId;
                  return (
                    <Pressable
                      key={addr.id}
                      accessibilityRole="radio"
                      accessibilityLabel={`ที่อยู่จัดส่ง ${addr.recipientName} ${addr.addressLine}`}
                      accessibilityState={{ checked: selected }}
                      onPress={() => setSelectedAddressId(addr.id)}
                      style={[
                        styles.selectableRow,
                        WebPointerStyle,
                        {
                          borderColor: selected ? colors.accent : colors.border,
                          backgroundColor: selected ? colors.surfaceSubtle : colors.surface,
                        },
                      ]}>
                      <Ionicons
                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                        size={20}
                        color={selected ? colors.accent : colors.textMuted}
                      />
                      <View style={styles.flex}>
                        <Text style={[Typography.bodyBold, { color: colors.text }]}>
                          {addr.recipientName} • {addr.phone}
                        </Text>
                        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                          {addr.addressLine} ต.{addr.subdistrict} อ.{addr.district} จ.
                          {addr.province} {addr.postalCode}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {/* 2. Shipping Method */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>รูปแบบการจัดส่ง</Text>
            <View style={styles.optionList}>
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel="จัดส่งมาตรฐาน Standard 2 ถึง 4 วันทำการ"
                accessibilityState={{ checked: shippingMethod === 'standard' }}
                onPress={() => setShippingMethod('standard')}
                style={[
                  styles.selectableRow,
                  WebPointerStyle,
                  {
                    borderColor: shippingMethod === 'standard' ? colors.accent : colors.border,
                    backgroundColor:
                      shippingMethod === 'standard' ? colors.surfaceSubtle : colors.surface,
                  },
                ]}>
                <Ionicons
                  name={shippingMethod === 'standard' ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={shippingMethod === 'standard' ? colors.accent : colors.textMuted}
                />
                <View style={styles.flex}>
                  <Text style={[Typography.bodyBold, { color: colors.text }]}>
                    จัดส่งมาตรฐาน Standard (2–4 วันทำการ)
                  </Text>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    ส่งฟรีเมื่อซื้อครบ {formatTHB(storeSettings.freeShippingThreshold)}
                  </Text>
                </View>
                <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                  {summary.qualifiesForFreeShipping
                    ? 'ฟรี'
                    : formatTHB(storeSettings.standardShippingFee)}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="radio"
                accessibilityLabel="จัดส่งด่วน Express 1 ถึง 2 วันทำการ"
                accessibilityState={{ checked: shippingMethod === 'express' }}
                onPress={() => setShippingMethod('express')}
                style={[
                  styles.selectableRow,
                  WebPointerStyle,
                  {
                    borderColor: shippingMethod === 'express' ? colors.accent : colors.border,
                    backgroundColor:
                      shippingMethod === 'express' ? colors.surfaceSubtle : colors.surface,
                  },
                ]}>
                <Ionicons
                  name={shippingMethod === 'express' ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={shippingMethod === 'express' ? colors.accent : colors.textMuted}
                />
                <View style={styles.flex}>
                  <Text style={[Typography.bodyBold, { color: colors.text }]}>
                    จัดส่งด่วน Express (1–2 วันทำการ)
                  </Text>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    แพ็กด่วนพิเศษส่งออกจากคลังในรอบถัดไป
                  </Text>
                </View>
                <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                  {formatTHB(storeSettings.expressShippingFee)}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* 3. Payment Method */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>วิธีการชำระเงิน</Text>
            <View style={styles.optionList}>
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel="พร้อมเพย์ QR หรือโอนเงินแนบสลิป"
                accessibilityState={{ checked: paymentMethod === 'promptpay' }}
                onPress={() => setPaymentMethod('promptpay')}
                style={[
                  styles.selectableRow,
                  WebPointerStyle,
                  {
                    borderColor: paymentMethod === 'promptpay' ? colors.accent : colors.border,
                    backgroundColor:
                      paymentMethod === 'promptpay' ? colors.surfaceSubtle : colors.surface,
                  },
                ]}>
                <Ionicons
                  name={paymentMethod === 'promptpay' ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={paymentMethod === 'promptpay' ? colors.accent : colors.textMuted}
                />
                <Ionicons name="qr-code-outline" size={22} color={colors.text} />
                <View style={styles.flex}>
                  <Text style={[Typography.bodyBold, { color: colors.text }]}>
                    พร้อมเพย์ QR / โอนเงินแนบสลิป
                  </Text>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    สแกน QR พร้อมเพย์ตรงยอดจริงผ่านแอปธนาคารใดก็ได้ แล้วแนบรูปสลิปยืนยัน
                  </Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="radio"
                accessibilityLabel="เก็บเงินปลายทาง COD"
                accessibilityState={{ checked: paymentMethod === 'cod' }}
                onPress={() => setPaymentMethod('cod')}
                style={[
                  styles.selectableRow,
                  WebPointerStyle,
                  {
                    borderColor: paymentMethod === 'cod' ? colors.accent : colors.border,
                    backgroundColor:
                      paymentMethod === 'cod' ? colors.surfaceSubtle : colors.surface,
                  },
                ]}>
                <Ionicons
                  name={paymentMethod === 'cod' ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={paymentMethod === 'cod' ? colors.accent : colors.textMuted}
                />
                <Ionicons name="cash-outline" size={22} color={colors.text} />
                <View style={styles.flex}>
                  <Text style={[Typography.bodyBold, { color: colors.text }]}>
                    เก็บเงินปลายทาง (COD)
                  </Text>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    ยืนยันออเดอร์ทันที ชำระเงินสดหรือโอนเมื่อได้รับพัสดุ
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>

          {/* 4. Order Items Preview & Note */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>
              รายการสินค้า ({items.length})
            </Text>
            {items.map((item) => (
              <View key={item.variantId} style={styles.miniItem}>
                <Image
                  source={{ uri: item.imageUrl }}
                  style={[styles.miniImage, { backgroundColor: colors.imageCanvas }]}
                  contentFit="cover"
                />
                <View style={styles.flex}>
                  <Text style={[Typography.captionBold, { color: colors.text }]} numberOfLines={1}>
                    {item.productName}
                  </Text>
                  <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                    {item.variantLabel} × {item.quantity}
                  </Text>
                </View>
                <Text style={[Typography.captionBold, styles.tabular, { color: colors.text }]}>
                  {formatTHB(item.unitPrice * item.quantity)}
                </Text>
              </View>
            ))}

            <Input
              label="หมายเหตุถึงร้านค้า (ไม่บังคับ)"
              placeholder="เช่น ฝากไว้ที่นิติบุคคล หรือโทรแจ้งก่อนจัดส่ง"
              value={note}
              onChangeText={setNote}
            />
          </View>

          {/* 5. Price Breakdown */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.summaryRow}>
              <Text style={[Typography.body, { color: colors.textSecondary }]}>ยอดรวมสินค้า</Text>
              <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                {formatTHB(summary.subtotal)}
              </Text>
            </View>
            {summary.discountAmount > 0 ? (
              <View style={styles.summaryRow}>
                <Text style={[Typography.body, { color: colors.success }]}>
                  ส่วนลด ({appliedCoupon?.code})
                </Text>
                <Text style={[Typography.bodyBold, styles.tabular, { color: colors.success }]}>
                  -{formatTHB(summary.discountAmount)}
                </Text>
              </View>
            ) : null}
            <View style={styles.summaryRow}>
              <Text style={[Typography.body, { color: colors.textSecondary }]}>ค่าจัดส่ง</Text>
              <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                {summary.shippingFee === 0 ? 'ฟรี' : formatTHB(summary.shippingFee)}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.summaryRow}>
              <View>
                <Text style={[Typography.subtitle, { color: colors.text }]}>ยอดชำระสุทธิ</Text>
                <Text style={[Typography.micro, { color: colors.textMuted }]}>
                  ราคารวมภาษีมูลค่าเพิ่ม (VAT 7%) แล้ว
                </Text>
              </View>
              <Text style={[Typography.title, styles.tabular, { color: colors.text }]}>
                {formatTHB(summary.totalAmount)}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Bottom Sticky Submit */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom + Spacing.two, Spacing.four),
          },
        ]}>
        <View style={styles.footerInner}>
          <View>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>ยอดชำระทั้งหมด</Text>
            <Text style={[Typography.subtitle, styles.tabular, { color: colors.text }]}>
              {formatTHB(summary.totalAmount)}
            </Text>
          </View>
          <Button
            label={
              paymentMethod === 'promptpay' ? 'สร้าง PromptPay QR' : 'ยืนยันคำสั่งซื้อ (COD)'
            }
            loading={submitting}
            disabled={!selectedAddress}
            onPress={() => void handlePlaceOrder()}
            style={styles.submitBtn}
          />
        </View>
      </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
  },
  scrollContent: {
    padding: Spacing.three,
    paddingBottom: Spacing.five,
    alignItems: 'center',
  },
  innerWrap: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  card: {
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.twoHalf,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionList: {
    gap: Spacing.two,
  },
  selectableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    padding: Spacing.twoHalf,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  miniItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  miniImage: {
    width: 48,
    height: 60,
    borderRadius: Radius.xs,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  divider: {
    height: 1,
  },
  footer: {
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.twoHalf,
    borderTopWidth: 1,
  },
  footerInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  submitBtn: {
    flex: 1,
    maxWidth: 260,
  },
  flex: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
