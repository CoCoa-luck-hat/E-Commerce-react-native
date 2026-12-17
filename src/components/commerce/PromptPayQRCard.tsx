import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useAppTheme, useTheme } from '@/hooks/use-theme';
import { useToastStore } from '@/stores/toast-store';
import { formatCountdown, formatPromptPayDisplay, formatTHBExact } from '@/utils/format';

interface PromptPayQRCardProps {
  orderNumber: string;
  amount: number;
  qrPayload?: string | null;
  promptpayId: string;
  promptpayAccountName: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  expiresAt?: string | null;
  nowMs?: number;
}

function buildQrSvgPath(payload: string): { size: number; path: string } | null {
  try {
    const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
    const size = qr.modules.size;
    let d = '';
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (qr.modules.get(row, col)) {
          d += `M${col} ${row}h1v1h-1z`;
        }
      }
    }
    return { size, path: d };
  } catch {
    return null;
  }
}

function PromptPayLiveStatus({
  expiresAt,
  externalNowMs,
}: {
  expiresAt?: string | null;
  externalNowMs?: number;
}) {
  const colors = useTheme();
  const reduced = useReducedMotion();
  const [internalNowMs, setInternalNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (externalNowMs != null) return;
    const id = setInterval(() => setInternalNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [externalNowMs]);

  const countdown = formatCountdown(expiresAt, externalNowMs ?? internalNowMs);
  const dotOpacity = useSharedValue(1);

  useEffect(() => {
    if (reduced || countdown.expired) {
      cancelAnimation(dotOpacity);
      dotOpacity.set(1);
      return;
    }
    dotOpacity.set(
      withRepeat(
        withSequence(withTiming(0.28, { duration: 900 }), withTiming(1, { duration: 900 })),
        -1,
        true
      )
    );
    return () => {
      cancelAnimation(dotOpacity);
    };
  }, [countdown.expired, dotOpacity, reduced]);

  const liveDotStyle = useAnimatedStyle(() => ({
    opacity: dotOpacity.get(),
  }));

  return (
    <>
      <View style={styles.liveRow}>
        <Animated.View
          style={[
            styles.liveDot,
            { backgroundColor: countdown.expired ? colors.danger : colors.success },
            liveDotStyle,
          ]}
        />
        <Text style={[Typography.micro, { color: colors.textSecondary }]}>
          {countdown.expired ? 'QR หมดอายุแล้ว' : 'พร้อมสแกนด้วยแอปธนาคารทุกแห่ง'}
        </Text>
      </View>

      <View
        accessibilityLiveRegion="polite"
        style={[
          styles.timerPill,
          {
            backgroundColor: countdown.expired ? colors.dangerSoft : colors.warningSoft,
          },
        ]}>
        <Ionicons
          name="time-outline"
          size={15}
          color={countdown.expired ? colors.danger : colors.warning}
        />
        <Text
          style={[
            Typography.captionBold,
            styles.tabular,
            { color: countdown.expired ? colors.danger : colors.warning },
          ]}>
          {countdown.expired
            ? 'QR หมดอายุแล้ว ระบบกำลังคืนสต็อกอัตโนมัติ'
            : `ชำระและแนบสลิปภายใน ${countdown.minutes}:${countdown.seconds} นาที`}
        </Text>
      </View>
    </>
  );
}

export function PromptPayQRCard({
  orderNumber,
  amount,
  qrPayload,
  promptpayId,
  promptpayAccountName,
  bankName,
  bankAccountNumber,
  bankAccountName,
  expiresAt,
  nowMs,
}: PromptPayQRCardProps) {
  const { colors, scheme } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const reduced = useReducedMotion();
  const showToast = useToastStore((s) => s.show);

  const qrSize = Math.max(176, Math.min(220, windowWidth - 112));
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduced) {
      cancelAnimation(pulse);
      pulse.set(1);
      return;
    }
    pulse.set(
      withRepeat(
        withSequence(withTiming(1.025, { duration: 1200 }), withTiming(1, { duration: 1200 })),
        -1,
        true
      )
    );
    return () => {
      cancelAnimation(pulse);
    };
  }, [pulse, reduced]);

  const qrPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.get() }],
  }));

  const svgMatrix = useMemo(() => {
    if (!qrPayload) return null;
    return buildQrSvgPath(qrPayload);
  }, [qrPayload]);

  const hasBankInfo = Boolean(bankName?.trim() && bankAccountNumber?.trim());

  const handleCopy = async (value: string, label: string) => {
    try {
      await Clipboard.setStringAsync(value);
      showToast(`คัดลอก${label}แล้ว`, 'success');
    } catch {
      showToast(`ไม่สามารถคัดลอก${label}ได้`, 'warning');
    }
  };

  return (
    <View style={styles.stack}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        {/* Authentic Thai QR Payment Header */}
        <View style={styles.thaiQrHeader}>
          <View style={styles.thaiQrLeft}>
            <Ionicons name="qr-code" size={18} color="#FFFFFF" />
            <Text style={[Typography.captionBold, styles.thaiQrTitle]}>
              THAI QR PAYMENT • พร้อมเพย์
            </Text>
          </View>
          <Text style={[Typography.micro, styles.thaiQrSub]}>PROMPTPAY</Text>
        </View>

        <View style={styles.body}>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            ยอดที่ต้องชำระ • ออเดอร์ {orderNumber}
          </Text>
          <Text style={[Typography.display, styles.tabular, { color: colors.text }]}>
            {formatTHBExact(amount)}
          </Text>

          {/* White Quiet-Zone Box with subtle live pulse frame */}
          <Animated.View
            style={[
              styles.qrOuterPulse,
              {
                backgroundColor:
                  scheme === 'dark' ? 'rgba(96, 165, 250, 0.16)' : 'rgba(17, 53, 102, 0.08)',
              },
              qrPulseStyle,
            ]}>
            <View
              accessible
              accessibilityLabel={`คิวอาร์โค้ดพร้อมเพย์ ยอดชำระ ${formatTHBExact(amount)}`}
              style={styles.qrFrame}>
              {svgMatrix ? (
                <Svg
                  width={qrSize}
                  height={qrSize}
                  viewBox={`-2 -2 ${svgMatrix.size + 4} ${svgMatrix.size + 4}`}>
                  <Rect
                    x={-2}
                    y={-2}
                    width={svgMatrix.size + 4}
                    height={svgMatrix.size + 4}
                    fill="#FFFFFF"
                  />
                  <Path d={svgMatrix.path} fill="#141413" />
                </Svg>
              ) : qrPayload ? (
                <View style={[styles.qrLoading, { width: qrSize, height: qrSize }]}>
                  <Ionicons name="alert-circle-outline" size={28} color="#B91C1C" />
                  <Text style={[Typography.caption, styles.qrErrorText]}>
                    ไม่สามารถสร้าง QR ได้ กรุณาโอนผ่านเลขพร้อมเพย์ด้านล่าง
                  </Text>
                </View>
              ) : (
                <View style={[styles.qrLoading, { width: qrSize, height: qrSize }]}>
                  <ActivityIndicator color="#141413" />
                  <Text style={[Typography.caption, { color: '#5A5752' }]}>
                    กำลังสร้าง PromptPay QR...
                  </Text>
                </View>
              )}
            </View>
          </Animated.View>

          <PromptPayLiveStatus expiresAt={expiresAt} externalNowMs={nowMs} />

          {/* PromptPay Recipient Details */}
          <View
            style={[
              styles.recipientBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}>
            <View style={styles.flex}>
              <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                ชื่อบัญชีรับเงินพร้อมเพย์
              </Text>
              <Text style={[Typography.bodyBold, { color: colors.text }]}>
                {promptpayAccountName}
              </Text>
              <Text style={[Typography.caption, styles.tabular, { color: colors.textSecondary }]}>
                พร้อมเพย์: {formatPromptPayDisplay(promptpayId)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`คัดลอกเลขพร้อมเพย์ ${formatPromptPayDisplay(promptpayId)}`}
              onPress={() => void handleCopy(promptpayId, 'เลขพร้อมเพย์')}
              style={[styles.copyBtn, WebPointerStyle, { borderColor: colors.borderStrong }]}
              hitSlop={8}>
              <Ionicons name="copy-outline" size={14} color={colors.text} />
              <Text style={[Typography.micro, { color: colors.text }]}>คัดลอก</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Optional Bank Transfer Box (shown automatically when Admin configures bank info) */}
      {hasBankInfo ? (
        <View
          style={[
            styles.bankCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.bankRow}>
            <View style={[styles.bankIcon, { backgroundColor: colors.surfaceSubtle }]}>
              <Ionicons name="business-outline" size={20} color={colors.text} />
            </View>
            <View style={styles.flex}>
              <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                หรือโอนผ่านบัญชีธนาคาร
              </Text>
              <Text style={[Typography.bodyBold, { color: colors.text }]}>{bankName}</Text>
              <Text style={[Typography.bodyBold, styles.tabular, { color: colors.warmAccent }]}>
                {bankAccountNumber}
              </Text>
              {bankAccountName ? (
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  ชื่อบัญชี: {bankAccountName}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`คัดลอกเลขบัญชีธนาคาร ${bankAccountNumber}`}
              onPress={() => void handleCopy(bankAccountNumber!, 'เลขบัญชีธนาคาร')}
              style={[styles.copyBtn, WebPointerStyle, { borderColor: colors.borderStrong }]}
              hitSlop={8}>
              <Ionicons name="copy-outline" size={14} color={colors.text} />
              <Text style={[Typography.micro, { color: colors.text }]}>คัดลอก</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: Spacing.twoHalf,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  thaiQrHeader: {
    backgroundColor: '#113566',
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  thaiQrLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  thaiQrTitle: {
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  thaiQrSub: {
    color: '#A6C8FF',
  },
  body: {
    padding: Spacing.four,
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  qrOuterPulse: {
    borderRadius: Radius.lg,
    padding: 4,
    marginVertical: Spacing.one,
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#E6E3DC',
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.pill,
  },
  qrLoading: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    padding: Spacing.two,
  },
  qrErrorText: {
    color: '#5A5752',
    textAlign: 'center',
  },
  recipientBox: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.twoHalf,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  bankCard: {
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  bankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  bankIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
  },
});
