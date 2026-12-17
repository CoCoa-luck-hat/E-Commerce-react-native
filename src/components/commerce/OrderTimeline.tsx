import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Order } from '@/types/commerce';
import { formatThaiDate } from '@/utils/format';

interface OrderTimelineProps {
  order: Order;
}

interface TimelineStep {
  key: string;
  label: string;
  timestamp?: string | null;
  done: boolean;
  current: boolean;
}

export function OrderTimeline({ order }: OrderTimelineProps) {
  const colors = useTheme();

  if (order.status === 'cancelled') {
    return (
      <View
        style={[
          styles.cancelledBox,
          { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
        ]}>
        <Ionicons name="close-circle" size={20} color={colors.danger} />
        <View style={styles.flex}>
          <Text style={[Typography.bodyBold, { color: colors.danger }]}>
            คำสั่งซื้อถูกยกเลิกแล้ว
          </Text>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            {order.cancelReason || 'ยกเลิกคำสั่งซื้อและคืนสต็อกแล้ว'} •{' '}
            {formatThaiDate(order.cancelledAt)}
          </Text>
        </View>
      </View>
    );
  }

  const rankMap: Record<string, number> = {
    pending_payment: 0,
    verifying_slip: 1,
    paid: 2,
    confirmed: 2,
    packing: 3,
    shipped: 4,
    delivered: 5,
  };
  const rank = rankMap[order.status] ?? 0;

  const steps: TimelineStep[] = [
    {
      key: 'created',
      label: 'สร้างคำสั่งซื้อแล้ว',
      timestamp: order.createdAt,
      done: true,
      current: rank === 0,
    },
    ...(order.paymentMethod === 'promptpay'
      ? [
          {
            key: 'slip',
            label: 'แนบสลิปโอนเงินแล้ว (รอตรวจสอบ)',
            timestamp: order.payment?.slipUploadedAt,
            done: rank >= 1,
            current: rank === 1,
          },
        ]
      : []),
    {
      key: 'paid',
      label:
        order.paymentMethod === 'promptpay'
          ? 'ยืนยันการชำระเงินแล้ว'
          : 'ยืนยันคำสั่งซื้อ (COD)',
      timestamp: order.paidAt || (order.paymentMethod === 'cod' ? order.createdAt : null),
      done: rank >= 2,
      current: rank === 2,
    },
    {
      key: 'packing',
      label: 'ร้านค้ากำลังแพ็กสินค้า',
      timestamp: null,
      done: rank >= 3,
      current: rank === 3,
    },
    {
      key: 'shipped',
      label: order.trackingNumber
        ? `จัดส่งแล้ว (${order.trackingCarrier || 'ขนส่ง'} • ${order.trackingNumber})`
        : 'จัดส่งพัสดุแล้ว',
      timestamp: order.shippedAt,
      done: rank >= 4,
      current: rank === 4,
    },
    {
      key: 'delivered',
      label: 'จัดส่งสำเร็จ',
      timestamp: order.deliveredAt,
      done: rank >= 5,
      current: rank === 5,
    },
  ];

  return (
    <View style={styles.container}>
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        return (
          <View key={step.key} style={styles.row}>
            <View style={styles.rail}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: step.done ? colors.accent : colors.surface,
                    borderColor: step.done ? colors.accent : colors.borderStrong,
                  },
                ]}>
                {step.done ? (
                  <Ionicons name="checkmark" size={11} color={colors.accentText} />
                ) : null}
              </View>
              {!isLast ? (
                <View
                  style={[
                    styles.line,
                    { backgroundColor: steps[index + 1]?.done ? colors.accent : colors.border },
                  ]}
                />
              ) : null}
            </View>
            <View style={styles.content}>
              <Text
                style={[
                  step.current ? Typography.bodyBold : Typography.captionBold,
                  { color: step.done ? colors.text : colors.textMuted },
                ]}>
                {step.label}
              </Text>
              {step.timestamp ? (
                <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                  {formatThaiDate(step.timestamp)}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.twoHalf,
    minHeight: 44,
  },
  rail: {
    alignItems: 'center',
    width: 22,
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    width: 2,
    flex: 1,
    marginVertical: 3,
  },
  content: {
    flex: 1,
    paddingBottom: Spacing.twoHalf,
    gap: 2,
  },
  cancelledBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.twoHalf,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
});
