import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PromptPayQRCard } from '@/components/commerce/PromptPayQRCard';
import { CelebrationBurst } from '@/components/motion/MotionPrimitives';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { EmptyState } from '@/components/ui/EmptyState';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type PromptPaySession, repository } from '@/services/repositories';
import { useToastStore } from '@/stores/toast-store';
import type { Order } from '@/types/commerce';
import { formatTHBExact } from '@/utils/format';

export default function PromptPayPaymentScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const showToast = useToastStore((s) => s.show);

  const [order, setOrder] = useState<Order | null>(null);
  const [session, setSession] = useState<PromptPaySession | null>(null);
  const [slipUri, setSlipUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submittingSlip, setSubmittingSlip] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let active = true;
    async function initPayment() {
      if (!orderId) {
        if (active) setLoading(false);
        return;
      }
      try {
        const fetched = await repository.getOrderById(orderId);
        if (!active) return;
        setOrder(fetched);
        if (fetched && fetched.status === 'pending_payment') {
          const pp = await repository.getPromptPaySession(orderId);
          if (active) setSession(pp);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'ไม่สามารถสร้าง PromptPay QR ได้';
        if (active) showToast(msg, 'danger', 4000);
      } finally {
        if (active) setLoading(false);
      }
    }
    void initPayment();
    return () => {
      active = false;
    };
  }, [orderId, showToast]);

  useEffect(() => {
    if (!orderId) return;
    return repository.subscribeToOrder(orderId, (updated) => {
      setOrder(updated);
      if (updated.status === 'paid' && Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    });
  }, [orderId]);

  const handlePickSlip = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.85,
      });
      if (result.canceled || !result.assets[0]?.uri) return;
      setSlipUri(result.assets[0].uri);
    } catch {
      showToast('ไม่สามารถเปิดคลังรูปภาพได้ กรุณาตรวจสอบสิทธิ์การเข้าถึงรูปภาพ', 'warning');
    }
  };

  const handleSubmitSlip = async () => {
    if (submittingSlip) return;
    if (!orderId || !slipUri) {
      showToast('กรุณาเลือกรูปสลิปโอนเงินก่อนกดส่ง', 'warning');
      return;
    }
    setSubmittingSlip(true);
    try {
      const updated = await repository.submitPaymentSlip(orderId, slipUri);
      setOrder(updated);
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      showToast('ส่งสลิปโอนเงินเรียบร้อยแล้ว รอร้านตรวจสอบยอดครับ', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ส่งสลิปไม่สำเร็จ', 'danger');
    } finally {
      setSubmittingSlip(false);
    }
  };

  const handleConfirmCancelOrder = async () => {
    if (!orderId || cancelling) return;
    setCancelling(true);
    try {
      await repository.cancelOrder(orderId, 'ลูกค้ายกเลิกก่อนชำระเงิน');
      setCancelConfirmOpen(false);
      showToast('ยกเลิกคำสั่งซื้อและคืนสต็อกแล้ว', 'default');
      router.replace(`/orders/${orderId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ยกเลิกไม่สำเร็จ', 'danger');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.text} />
        <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 12 }]}>
          กำลังสร้าง PromptPay QR สำหรับออเดอร์ของคุณ...
        </Text>
      </View>
    );
  }

  if (!order) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="receipt-outline"
          title="ไม่พบคำสั่งซื้อนี้"
          actionLabel="กลับหน้าแรก"
          onAction={() => router.replace('/(tabs)')}
        />
      </View>
    );
  }

  if (order.status === 'verifying_slip') {
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: colors.background }]}
        contentContainerStyle={[
          styles.statusScroll,
          { paddingBottom: Math.max(insets.bottom + Spacing.four, Spacing.five) },
        ]}>
        <CelebrationBurst icon="time" tint={colors.warning} softBg={colors.warningSoft} />
        <Text style={[Typography.title, styles.centerText, { color: colors.text }]}>
          ส่งสลิปเรียบร้อยแล้ว
        </Text>
        <Text style={[Typography.body, styles.centerText, { color: colors.textSecondary }]}>
          ออเดอร์ {order.orderNumber} ยอด {formatTHBExact(order.totalAmount)} อยู่ระหว่างรอเจ้าของร้านตรวจสอบสลิปและยืนยันยอดเงิน
        </Text>
        {order.payment?.slipImageUrl ? (
          <Image
            source={{ uri: order.payment.slipImageUrl }}
            style={[styles.uploadedSlipPreview, { borderColor: colors.border }]}
            contentFit="contain"
          />
        ) : null}
        <View style={styles.statusBtns}>
          <Button
            label="ดูรายละเอียดคำสั่งซื้อ"
            onPress={() => router.replace(`/orders/${order.id}`)}
            fullWidth
          />
          <Button
            label="กลับไปช้อปต่อ"
            variant="outline"
            onPress={() => router.replace('/(tabs)')}
            fullWidth
          />
        </View>
      </ScrollView>
    );
  }

  if (
    order.status === 'paid' ||
    order.status === 'packing' ||
    order.status === 'shipped' ||
    order.status === 'delivered'
  ) {
    return (
      <View style={[styles.center, styles.padded, { backgroundColor: colors.background }]}>
        <CelebrationBurst
          icon="checkmark-circle"
          tint={colors.success}
          softBg={colors.successSoft}
        />
        <Text style={[Typography.title, styles.centerText, { color: colors.text }]}>
          ชำระเงินสำเร็จแล้ว!
        </Text>
        <Text style={[Typography.body, styles.centerText, { color: colors.textSecondary }]}>
          ออเดอร์ {order.orderNumber} ยอด {formatTHBExact(order.totalAmount)} ได้รับการยืนยันเรียบร้อยแล้ว
        </Text>
        <View style={styles.statusBtns}>
          <Button
            label="ดูรายละเอียดคำสั่งซื้อ"
            onPress={() => router.replace(`/orders/${order.id}`)}
            fullWidth
          />
          <Button
            label="กลับไปช้อปต่อ"
            variant="outline"
            onPress={() => router.replace('/(tabs)')}
            fullWidth
          />
        </View>
      </View>
    );
  }

  if (order.status === 'cancelled') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="close-circle-outline"
          title="คำสั่งซื้อถูกยกเลิกหรือหมดเวลาแล้ว"
          description={order.cancelReason ?? 'สต็อกสินค้าถูกคืนกลับเข้าระบบเรียบร้อยแล้ว'}
          actionLabel="ดูคำสั่งซื้อทั้งหมด"
          onAction={() => router.replace('/orders')}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.scrollContent,
        { paddingBottom: Math.max(insets.bottom + Spacing.four, Spacing.five) },
      ]}
      showsVerticalScrollIndicator={false}>
      <View style={styles.innerWrap}>
        {/* Slip Rejection Notice if Admin asked for re-upload */}
        {order.payment?.slipRejectionReason ? (
          <View
            style={[
              styles.rejectBox,
              { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
            ]}>
            <Ionicons name="alert-circle" size={20} color={colors.danger} />
            <View style={styles.flex}>
              <Text style={[Typography.captionBold, { color: colors.danger }]}>
                กรุณาแนบสลิปโอนเงินใหม่อีกครั้ง
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                เหตุผลจากร้านค้า: {order.payment.slipRejectionReason}
              </Text>
            </View>
          </View>
        ) : null}

        {session ? (
          <PromptPayQRCard
            orderNumber={order.orderNumber}
            amount={order.totalAmount}
            qrPayload={session.qrPayload}
            promptpayId={session.promptpayId}
            promptpayAccountName={session.promptpayAccountName}
            bankName={session.bankName}
            bankAccountNumber={session.bankAccountNumber}
            bankAccountName={session.bankAccountName}
            expiresAt={session.expiresAt}
          />
        ) : null}

        {/* Upload Transfer Slip Card */}
        <View
          style={[
            styles.slipCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[Typography.bodyBold, { color: colors.text }]}>
            แนบหลักฐานการโอนเงิน (สลิป)
          </Text>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            หลังสแกน QR โอนยอด {formatTHBExact(order.totalAmount)} เรียบร้อยแล้ว กรุณาอัปโหลดรูปสลิปเพื่อให้เจ้าของร้านตรวจสอบและอนุมัติออเดอร์
          </Text>

          {slipUri ? (
            <View style={styles.slipPreviewWrap}>
              <Image
                source={{ uri: slipUri }}
                style={[styles.slipPreview, { borderColor: colors.border }]}
                contentFit="contain"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="เปลี่ยนรูปสลิปโอนเงิน"
                onPress={() => void handlePickSlip()}
                hitSlop={10}
                style={WebPointerStyle}>
                <Text style={[Typography.captionBold, { color: colors.warmAccent }]}>
                  เปลี่ยนรูปสลิป
                </Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="เลือกรูปสลิปโอนเงินจากแกลเลอรี"
              onPress={() => void handlePickSlip()}
              style={[
                styles.uploadDropzone,
                WebPointerStyle,
                { borderColor: colors.borderStrong, backgroundColor: colors.background },
              ]}>
              <Ionicons name="cloud-upload-outline" size={28} color={colors.textSecondary} />
              <Text style={[Typography.bodyBold, { color: colors.text }]}>
                แตะเพื่อเลือกรูปสลิปจากแกลเลอรี
              </Text>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>
                รองรับไฟล์ภาพ JPG / PNG
              </Text>
            </Pressable>
          )}

          <Button
            label="ยืนยันส่งสลิปโอนเงิน"
            loading={submittingSlip}
            disabled={!slipUri}
            onPress={() => void handleSubmitSlip()}
            leftIcon={<Ionicons name="checkmark-circle-outline" size={18} color={colors.accentText} />}
            fullWidth
          />
        </View>

        <Button
          label="ยกเลิกคำสั่งซื้อ (คืนสต็อกทันที)"
          variant="ghost"
          onPress={() => setCancelConfirmOpen(true)}
          fullWidth
        />
      </View>

      <ConfirmModal
        visible={cancelConfirmOpen}
        title="ยกเลิกคำสั่งซื้อนี้?"
        message="ระบบจะยกเลิกคำสั่งซื้อและคืนสต็อกสินค้ากลับเข้าร้านทันที"
        confirmLabel="ยืนยันยกเลิก"
        cancelLabel="ไม่ยกเลิก"
        destructive
        loading={cancelling}
        onConfirm={() => void handleConfirmCancelOrder()}
        onCancel={() => setCancelConfirmOpen(false)}
      />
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
    gap: Spacing.twoHalf,
  },
  padded: {
    padding: Spacing.four,
  },
  scrollContent: {
    padding: Spacing.three,
    alignItems: 'center',
  },
  statusScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.twoHalf,
  },
  innerWrap: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  rejectBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  slipCard: {
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.twoHalf,
  },
  uploadDropzone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: Radius.md,
    paddingVertical: Spacing.four,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    gap: 6,
  },
  slipPreviewWrap: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  slipPreview: {
    width: '100%',
    height: 260,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  uploadedSlipPreview: {
    width: 240,
    height: 280,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginVertical: Spacing.two,
  },
  centerText: {
    textAlign: 'center',
    maxWidth: 320,
  },
  statusBtns: {
    width: '100%',
    maxWidth: 320,
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
