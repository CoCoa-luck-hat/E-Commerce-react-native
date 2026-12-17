import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { OrderTimeline } from '@/components/commerce/OrderTimeline';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { MaxContentWidth, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useToastStore } from '@/stores/toast-store';
import type { Order, OrderStatus } from '@/types/commerce';
import {
  formatThaiDate,
  formatTHB,
  getOrderStatusMeta,
  getPaymentMethodLabel,
} from '@/utils/format';

const CARRIERS = ['Flash Express', 'Kerry Express', 'Thailand Post (EMS)', 'J&T Express'];

export default function AdminOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useTheme();
  const showToast = useToastStore((s) => s.show);

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [carrier, setCarrier] = useState('Flash Express');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [slipModalOpen, setSlipModalOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const data = await repository.getOrderById(id);
      setOrder(data);
      if (data?.trackingCarrier) setCarrier(data.trackingCarrier);
      if (data?.trackingNumber) setTrackingNumber(data.trackingNumber);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleApproveSlip = async () => {
    if (!order) return;
    setUpdating(true);
    try {
      const updated = await repository.approvePaymentSlipAdmin(order.id);
      setOrder(updated);
      showToast('อนุมัติการชำระเงินเรียบร้อยแล้ว', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'อนุมัติไม่สำเร็จ', 'danger');
    } finally {
      setUpdating(false);
    }
  };

  const handleRejectSlip = async () => {
    if (!order) return;
    setUpdating(true);
    try {
      const updated = await repository.rejectPaymentSlipAdmin(
        order.id,
        rejectReason || 'ยอดเงินไม่ตรงหรือรูปสลิปไม่ชัดเจน กรุณาแนบสลิปใหม่อีกครั้ง'
      );
      setOrder(updated);
      setRejectReason('');
      showToast('ปฏิเสธสลิปและแจ้งให้ลูกค้าแนบใหม่แล้ว', 'default');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ทำรายการไม่สำเร็จ', 'danger');
    } finally {
      setUpdating(false);
    }
  };

  const handleStatusChange = async (nextStatus: OrderStatus) => {
    if (!order) return;
    if (nextStatus === 'shipped' && !trackingNumber.trim()) {
      showToast('กรุณากรอกเลขพัสดุก่อนเปลี่ยนเป็นสถานะจัดส่งแล้ว', 'warning');
      return;
    }

    setUpdating(true);
    try {
      const updated = await repository.updateOrderStatusAdmin({
        orderId: order.id,
        status: nextStatus,
        trackingCarrier: nextStatus === 'shipped' ? carrier : order.trackingCarrier,
        trackingNumber: nextStatus === 'shipped' ? trackingNumber : order.trackingNumber,
      });
      setOrder(updated);
      showToast('อัปเดตสถานะออเดอร์และแจ้งเตือนลูกค้าแล้ว', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'อัปเดตไม่สำเร็จ', 'danger');
    } finally {
      setUpdating(false);
    }
  };

  const handleCancelOrder = () => {
    if (!order) return;
    Alert.alert(
      'ยกเลิกคำสั่งซื้อนี้?',
      'สต็อกสินค้าจะถูกคืนกลับเข้าระบบและแจ้งเตือนลูกค้าทันที',
      [
        { text: 'ไม่ยกเลิก', style: 'cancel' },
        {
          text: 'ยืนยันยกเลิก',
          style: 'destructive',
          onPress: () => void handleStatusChange('cancelled'),
        },
      ]
    );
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
          icon="cube-outline"
          title="ไม่พบออเดอร์นี้"
          actionLabel="กลับ"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const meta = getOrderStatusMeta(order.status);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}>
      <View style={styles.innerWrap}>
        {/* Header */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={[Typography.subtitle, { color: colors.text }]}>{order.orderNumber}</Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                {formatThaiDate(order.createdAt)} • {getPaymentMethodLabel(order.paymentMethod)}
              </Text>
            </View>
            <Badge label={meta.label} tone={meta.tone} />
          </View>
          <OrderTimeline order={order} />
        </View>

        {/* Slip Inspection & Approval Section */}
        {order.payment?.slipImageUrl ? (
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor:
                  order.status === 'verifying_slip' ? colors.warning : colors.border,
              },
            ]}>
            <View style={styles.rowBetween}>
              <Text style={[Typography.bodyBold, { color: colors.text }]}>
                หลักฐานการโอนเงิน (สลิป)
              </Text>
              <Text style={[Typography.bodyBold, styles.tabular, { color: colors.warmAccent }]}>
                ยอด {formatTHB(order.totalAmount)}
              </Text>
            </View>

            <Pressable onPress={() => setSlipModalOpen(true)}>
              <Image
                source={{ uri: order.payment.slipImageUrl }}
                style={[styles.slipImage, { borderColor: colors.border }]}
                contentFit="contain"
              />
              <Text style={[Typography.micro, styles.zoomHint, { color: colors.textSecondary }]}>
                แตะที่รูปสลิปเพื่อขยายเต็มจอ
              </Text>
            </Pressable>

            {order.status === 'verifying_slip' ? (
              <View style={styles.slipActions}>
                <Button
                  label="อนุมัติการชำระเงิน (ยอดตรง)"
                  loading={updating}
                  onPress={handleApproveSlip}
                  leftIcon={
                    <Ionicons name="checkmark-circle" size={18} color={colors.accentText} />
                  }
                  fullWidth
                />

                <Input
                  label="เหตุผลกรณีปฏิเสธสลิป (ไม่บังคับ)"
                  placeholder="เช่น ยอดโอนไม่ตรง หรือสลิปไม่ชัดเจน"
                  value={rejectReason}
                  onChangeText={setRejectReason}
                />

                <Button
                  label="ปฏิเสธสลิป (ให้ลูกค้าแนบใหม่)"
                  variant="outline"
                  disabled={updating}
                  onPress={handleRejectSlip}
                  fullWidth
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Fulfillment Controls */}
        {order.status !== 'cancelled' && order.status !== 'delivered' ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>จัดการการจัดส่ง (Fulfillment)</Text>

            {order.status === 'paid' || order.status === 'confirmed' ? (
              <Button
                label="1. เริ่มแพ็กสินค้า (เปลี่ยนเป็น กำลังเตรียมพัสดุ)"
                loading={updating}
                onPress={() => handleStatusChange('packing')}
                fullWidth
              />
            ) : null}

            {['paid', 'confirmed', 'packing'].includes(order.status) ? (
              <View style={styles.trackingBox}>
                <Text style={[Typography.captionBold, { color: colors.text }]}>
                  บริษัทขนส่ง & เลขพัสดุ
                </Text>
                <View style={styles.chipWrap}>
                  {CARRIERS.map((c) => {
                    const active = carrier === c;
                    return (
                      <Pressable
                        key={c}
                        onPress={() => setCarrier(c)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.accent : colors.background,
                            borderColor: active ? colors.accent : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.micro,
                            { color: active ? colors.accentText : colors.text },
                          ]}>
                          {c}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Input
                  label="เลขพัสดุ (Tracking Number)"
                  placeholder="เช่น TH01498273645A"
                  autoCapitalize="characters"
                  value={trackingNumber}
                  onChangeText={setTrackingNumber}
                />

                <Button
                  label="2. บันทึกเลขพัสดุและเปลี่ยนเป็น จัดส่งแล้ว"
                  variant={order.status === 'packing' ? 'primary' : 'outline'}
                  loading={updating}
                  onPress={() => handleStatusChange('shipped')}
                  fullWidth
                />
              </View>
            ) : null}

            {order.status === 'shipped' ? (
              <Button
                label="3. ยืนยันจัดส่งถึงลูกค้าแล้ว (Delivered)"
                loading={updating}
                onPress={() => handleStatusChange('delivered')}
                fullWidth
              />
            ) : null}

            <Button
              label="ยกเลิกออเดอร์และคืนสต็อก"
              variant="ghost"
              disabled={updating}
              onPress={handleCancelOrder}
              fullWidth
            />
          </View>
        ) : null}

        {/* Customer Address */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.bodyBold, { color: colors.text }]}>ข้อมูลผู้รับพัสดุ</Text>
          <Text style={[Typography.body, { color: colors.text }]}>
            {order.shippingAddress.recipientName} • {order.shippingAddress.phone}
          </Text>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            {order.shippingAddress.addressLine} ต.{order.shippingAddress.subdistrict} อ.
            {order.shippingAddress.district} จ.{order.shippingAddress.province}{' '}
            {order.shippingAddress.postalCode}
          </Text>
          {order.note ? (
            <Text style={[Typography.caption, { color: colors.warmAccent }]}>
              หมายเหตุลูกค้า: {order.note}
            </Text>
          ) : null}
        </View>

        {/* Items */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.bodyBold, { color: colors.text }]}>
            รายการสินค้า ({order.items.length})
          </Text>
          {order.items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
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
              </View>
              <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                {formatTHB(item.lineTotal)}
              </Text>
            </View>
          ))}
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.rowBetween}>
            <Text style={[Typography.subtitle, { color: colors.text }]}>ยอดสุทธิ</Text>
            <Text style={[Typography.title, styles.tabular, { color: colors.text }]}>
              {formatTHB(order.totalAmount)}
            </Text>
          </View>
        </View>
      </View>

      {/* Fullscreen Slip Zoom Modal */}
      <Modal
        visible={slipModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSlipModalOpen(false)}>
        <Pressable
          onPress={() => setSlipModalOpen(false)}
          style={[styles.zoomBackdrop, { backgroundColor: colors.overlay }]}>
          {order.payment?.slipImageUrl ? (
            <Image
              source={{ uri: order.payment.slipImageUrl }}
              style={styles.zoomImage}
              contentFit="contain"
            />
          ) : null}
          <Text style={[Typography.captionBold, styles.zoomCloseText]}>แตะที่ใดก็ได้เพื่อปิด</Text>
        </Pressable>
      </Modal>
    </ScrollView>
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
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  slipImage: {
    width: '100%',
    height: 280,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  zoomHint: {
    textAlign: 'center',
    marginTop: 6,
  },
  slipActions: {
    gap: Spacing.two,
  },
  trackingBox: {
    gap: Spacing.two,
    paddingTop: Spacing.one,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  thumb: {
    width: 52,
    height: 66,
    borderRadius: Radius.xs,
  },
  divider: {
    height: 1,
  },
  zoomBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  zoomImage: {
    width: '100%',
    height: '80%',
  },
  zoomCloseText: {
    color: '#FFFFFF',
  },
  flex: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
