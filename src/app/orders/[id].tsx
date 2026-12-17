import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ContactStoreSheet } from '@/components/commerce/ContactStoreSheet';
import { OrderTimeline } from '@/components/commerce/OrderTimeline';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import type { Order, OrderItem } from '@/types/commerce';
import {
  canCustomerCancelOrder,
  formatThaiDate,
  formatTHB,
  getOrderStatusMeta,
  getPaymentMethodLabel,
  getShippingMethodLabel,
} from '@/utils/format';

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.show);

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [contactOpen, setContactOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // Verified Review Modal state
  const [reviewTarget, setReviewTarget] = useState<OrderItem | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    try {
      const data = await repository.getOrderById(id);
      setOrder(data);
    } catch {
      showToast('ไม่สามารถโหลดข้อมูลคำสั่งซื้อได้', 'danger');
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    if (!id) return;
    return repository.subscribeToOrder(id, (updated) => {
      setOrder(updated);
    });
  }, [id]);

  const handleCopy = async (text: string, label: string) => {
    try {
      await Clipboard.setStringAsync(text);
      showToast(`คัดลอก${label}แล้ว`, 'success');
    } catch {
      showToast(`ไม่สามารถคัดลอก${label}ได้`, 'warning');
    }
  };

  const handleConfirmCancel = async () => {
    if (!order || cancelling) return;
    setCancelling(true);
    try {
      const updated = await repository.cancelOrder(order.id);
      setOrder(updated);
      setCancelConfirmOpen(false);
      showToast('ยกเลิกคำสั่งซื้อและคืนสต็อกแล้ว', 'default');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ยกเลิกไม่สำเร็จ', 'danger');
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitReview = async () => {
    if (submittingReview || !order || !reviewTarget || !user) return;
    setSubmittingReview(true);
    try {
      await repository.submitReview({
        userId: user.id,
        orderId: order.id,
        productId: reviewTarget.productId,
        rating,
        comment,
      });
      showToast('ขอบคุณสำหรับรีวิวสินค้าครับ!', 'success');
      setReviewTarget(null);
      setComment('');
      setRating(5);
      await loadOrder();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ส่งรีวิวไม่สำเร็จ', 'danger');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.text} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="receipt-outline"
          title="ไม่พบคำสั่งซื้อนี้"
          actionLabel="กลับไปหน้าคำสั่งซื้อ"
          onAction={() => router.replace('/orders')}
        />
      </View>
    );
  }

  const meta = getOrderStatusMeta(order.status);
  const canCancel = canCustomerCancelOrder(order.status, order.paymentMethod);

  const reviewCard = (
    <View
      accessibilityViewIsModal
      style={[
        styles.modalCard,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}>
      <View style={styles.rowBetween}>
        <Text style={[Typography.subtitle, { color: colors.text }]}>รีวิวและให้คะแนนสินค้า</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ปิดหน้าต่างรีวิว"
          onPress={() => setReviewTarget(null)}
          hitSlop={10}
          style={[styles.closeBtn, WebPointerStyle]}>
          <Ionicons name="close" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>
      <Text style={[Typography.caption, { color: colors.textSecondary }]} numberOfLines={2}>
        {reviewTarget?.productName}
      </Text>

      <View style={styles.starPicker}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable
            key={star}
            accessibilityRole="button"
            accessibilityLabel={`ให้คะแนน ${star} ดาว`}
            accessibilityState={{ selected: star <= rating }}
            onPress={() => setRating(star)}
            hitSlop={8}
            style={[styles.starBtn, WebPointerStyle]}>
            <Ionicons
              name={star <= rating ? 'star' : 'star-outline'}
              size={32}
              color="#D99B26"
            />
          </Pressable>
        ))}
      </View>

      <Input
        label="ความคิดเห็นของคุณ"
        placeholder="แชร์ความประทับใจ เนื้อผ้า ทรง หรือขนาดไซส์..."
        multiline
        value={comment}
        onChangeText={setComment}
      />

      <View style={styles.modalBtns}>
        <Button
          label="ยกเลิก"
          variant="outline"
          disabled={submittingReview}
          onPress={() => setReviewTarget(null)}
          style={styles.flex}
        />
        <Button
          label="ส่งรีวิว"
          loading={submittingReview}
          onPress={() => void handleSubmitReview()}
          style={styles.flex}
        />
      </View>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing.four, Spacing.five) },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.innerWrap}>
          {/* Order Header & Status */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.rowBetween}>
              <View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`คัดลอกเลขคำสั่งซื้อ ${order.orderNumber}`}
                  onPress={() => void handleCopy(order.orderNumber, 'เลขคำสั่งซื้อ')}
                  hitSlop={8}
                  style={[styles.copyRow, WebPointerStyle]}>
                  <Text style={[Typography.subtitle, { color: colors.text }]}>
                    {order.orderNumber}
                  </Text>
                  <Ionicons name="copy-outline" size={15} color={colors.textMuted} />
                </Pressable>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  สั่งซื้อเมื่อ {formatThaiDate(order.createdAt)}
                </Text>
              </View>
              <Badge label={meta.label} tone={meta.tone} />
            </View>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {meta.description}
            </Text>

            {order.status === 'pending_payment' ? (
              <Button
                label="ไปหน้าสแกน PromptPay QR / แนบสลิป"
                onPress={() => router.push(`/payment/${order.id}`)}
                fullWidth
              />
            ) : null}

            {order.payment?.slipImageUrl ? (
              <View style={styles.slipPreviewBox}>
                <Text style={[Typography.captionBold, { color: colors.text }]}>
                  สลิปโอนเงินที่แนบไว้
                </Text>
                <Image
                  source={{ uri: order.payment.slipImageUrl }}
                  style={[styles.slipThumb, { borderColor: colors.border }]}
                  contentFit="contain"
                />
              </View>
            ) : null}
          </View>

          {/* Tracking Card */}
          {order.trackingNumber ? (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.infoSoft, borderColor: colors.info },
              ]}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={[Typography.captionBold, { color: colors.info }]}>
                    เลขพัสดุ • {order.trackingCarrier || 'ขนส่งมาตรฐาน'}
                  </Text>
                  <Text style={[Typography.subtitle, styles.tabular, { color: colors.text }]}>
                    {order.trackingNumber}
                  </Text>
                </View>
                <Button
                  label="คัดลอก"
                  size="sm"
                  variant="outline"
                  onPress={() => void handleCopy(order.trackingNumber!, 'เลขพัสดุ')}
                />
              </View>
            </View>
          ) : null}

          {/* Order Timeline */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>ไทม์ไลน์สถานะพัสดุ</Text>
            <OrderTimeline order={order} />
          </View>

          {/* Items + Verified Review CTA */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>
              รายการสินค้า ({order.items.length})
            </Text>
            {order.items.map((item) => (
              <View key={item.id} style={styles.itemBlock}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`ดูรายละเอียดสินค้า ${item.productName}`}
                  onPress={() => router.push(`/product/${item.productId}`)}
                  style={[styles.itemRow, WebPointerStyle]}>
                  <Image
                    source={{ uri: item.imageUrl }}
                    style={[styles.thumb, { backgroundColor: colors.imageCanvas }]}
                    contentFit="cover"
                  />
                  <View style={styles.flex}>
                    <Text style={[Typography.bodyBold, { color: colors.text }]} numberOfLines={2}>
                      {item.productName}
                    </Text>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      {item.variantLabel} × {item.quantity}
                    </Text>
                    <Text style={[Typography.captionBold, styles.tabular, { color: colors.text }]}>
                      {formatTHB(item.lineTotal)}
                    </Text>
                  </View>
                </Pressable>

                {order.status === 'delivered' ? (
                  item.hasReviewed ? (
                    <Badge label="รีวิวแล้ว ✓" tone="success" />
                  ) : (
                    <Button
                      label="เขียนรีวิวและให้ดาวสินค้านี้"
                      size="sm"
                      variant="outline"
                      leftIcon={<Ionicons name="star-outline" size={15} color={colors.text} />}
                      onPress={() => {
                        setReviewTarget(item);
                        setRating(5);
                        setComment('');
                      }}
                    />
                  )
                ) : null}
              </View>
            ))}
          </View>

          {/* Address & Payment Summary */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>ที่อยู่จัดส่ง</Text>
            <Text style={[Typography.body, { color: colors.text }]}>
              {order.shippingAddress.recipientName} • {order.shippingAddress.phone}
            </Text>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {order.shippingAddress.addressLine} ต.{order.shippingAddress.subdistrict} อ.
              {order.shippingAddress.district} จ.{order.shippingAddress.province}{' '}
              {order.shippingAddress.postalCode}
            </Text>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.rowBetween}>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>การชำระเงิน</Text>
              <Text style={[Typography.captionBold, { color: colors.text }]}>
                {getPaymentMethodLabel(order.paymentMethod)}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>การจัดส่ง</Text>
              <Text style={[Typography.captionBold, { color: colors.text }]}>
                {getShippingMethodLabel(order.shippingMethod)}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.rowBetween}>
              <Text style={[Typography.body, { color: colors.textSecondary }]}>ยอดรวมสินค้า</Text>
              <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                {formatTHB(order.subtotal)}
              </Text>
            </View>
            {order.discountAmount > 0 ? (
              <View style={styles.rowBetween}>
                <Text style={[Typography.body, { color: colors.success }]}>
                  ส่วนลด ({order.couponCode || 'คูปอง'})
                </Text>
                <Text style={[Typography.bodyBold, styles.tabular, { color: colors.success }]}>
                  -{formatTHB(order.discountAmount)}
                </Text>
              </View>
            ) : null}
            <View style={styles.rowBetween}>
              <Text style={[Typography.body, { color: colors.textSecondary }]}>ค่าจัดส่ง</Text>
              <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                {order.shippingFee === 0 ? 'ฟรี' : formatTHB(order.shippingFee)}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <View>
                <Text style={[Typography.subtitle, { color: colors.text }]}>ยอดสุทธิ</Text>
                <Text style={[Typography.micro, { color: colors.textMuted }]}>
                  รวม VAT 7% แล้ว
                </Text>
              </View>
              <Text style={[Typography.title, styles.tabular, { color: colors.text }]}>
                {formatTHB(order.totalAmount)}
              </Text>
            </View>
          </View>

          {/* Policy Actions: Cancel vs Contact Store */}
          <View style={styles.actionStack}>
            {canCancel ? (
              <Button
                label="ยกเลิกคำสั่งซื้อ (คืนสต็อก)"
                variant="outline"
                onPress={() => setCancelConfirmOpen(true)}
                fullWidth
              />
            ) : order.status !== 'cancelled' ? (
              <View
                style={[
                  styles.policyNote,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                ]}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  คำสั่งซื้อที่ชำระเงินแล้วหรืออยู่ระหว่างเตรียมพัสดุไม่สามารถยกเลิกเองในแอปได้
                  หากต้องการแก้ไขที่อยู่หรือสอบถามเพิ่มเติม กรุณาติดต่อร้านค้าโดยตรง
                </Text>
              </View>
            ) : null}

            <Button
              label="ติดต่อร้านค้า (LINE OA / โทร / อีเมล)"
              variant="secondary"
              leftIcon={
                <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.text} />
              }
              onPress={() => setContactOpen(true)}
              fullWidth
            />
          </View>
        </View>
      </ScrollView>

      <ContactStoreSheet
        visible={contactOpen}
        onClose={() => setContactOpen(false)}
        contextOrderNumber={order.orderNumber}
      />

      <ConfirmModal
        visible={cancelConfirmOpen}
        title="ยกเลิกคำสั่งซื้อ?"
        message="สต็อกสินค้าในคำสั่งซื้อนี้จะถูกคืนกลับเข้าระบบทันที"
        confirmLabel="ยืนยันยกเลิก"
        cancelLabel="ไม่ยกเลิก"
        destructive
        loading={cancelling}
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => setCancelConfirmOpen(false)}
      />

      {/* Verified Review Modal */}
      <Modal
        visible={Boolean(reviewTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setReviewTarget(null)}>
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ปิดหน้าต่างรีวิว"
            onPress={() => setReviewTarget(null)}
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          />
          {Platform.OS === 'web' ? (
            reviewCard
          ) : (
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              style={styles.modalKeyboard}>
              {reviewCard}
            </KeyboardAvoidingView>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: Spacing.three,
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
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  copyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemBlock: {
    gap: Spacing.two,
    paddingBottom: Spacing.two,
  },
  itemRow: {
    flexDirection: 'row',
    gap: Spacing.twoHalf,
    alignItems: 'center',
  },
  thumb: {
    width: 62,
    height: 78,
    borderRadius: Radius.sm,
  },
  divider: {
    height: 1,
  },
  actionStack: {
    gap: Spacing.two,
  },
  policyNote: {
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  slipPreviewBox: {
    gap: Spacing.two,
    paddingTop: Spacing.one,
  },
  slipThumb: {
    width: '100%',
    height: 220,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.three,
  },
  modalKeyboard: {
    width: '100%',
    alignItems: 'center',
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starPicker: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  starBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtns: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
