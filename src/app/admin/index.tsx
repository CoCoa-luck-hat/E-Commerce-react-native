import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/Badge';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useToastStore } from '@/stores/toast-store';
import type { AdminDashboardMetrics } from '@/types/commerce';
import { formatTHB } from '@/utils/format';

export default function AdminDashboardScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const showToast = useToastStore((s) => s.show);
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false, isActive?: () => boolean) => {
      if (isRefresh) setRefreshing(true);
      try {
        const data = await repository.getAdminDashboardMetrics();
        if (isActive && !isActive()) return;
        setMetrics(data);
      } catch (err) {
        if (!isActive || isActive()) {
          showToast(err instanceof Error ? err.message : 'ไม่สามารถโหลดแดชบอร์ดได้', 'danger');
        }
      } finally {
        if (!isActive || isActive()) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [showToast]
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void load(false, () => active);
      return () => {
        active = false;
      };
    }, [load])
  );

  if (loading && !metrics) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.text} />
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
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void load(true)}
          tintColor={colors.text}
        />
      }>
      <View style={styles.innerWrap}>
        {/* Revenue KPIs */}
        <View style={styles.kpiGrid}>
          <View
            style={[
              styles.kpiHero,
              { backgroundColor: colors.accent },
            ]}>
            <Text style={[Typography.micro, { color: colors.accentText, opacity: 0.78 }]}>
              ยอดขายเดือนนี้
            </Text>
            <Text style={[Typography.display, styles.tabular, { color: colors.accentText }]}>
              {formatTHB(metrics?.monthRevenue ?? 0)}
            </Text>
            <View style={styles.kpiHeroSubRow}>
              <Text style={[Typography.caption, { color: colors.accentText, opacity: 0.88 }]}>
                วันนี้: {formatTHB(metrics?.todayRevenue ?? 0)}
              </Text>
              <Text style={[Typography.caption, { color: colors.accentText, opacity: 0.88 }]}>
                สะสมทั้งหมด: {formatTHB(metrics?.totalRevenue ?? 0)}
              </Text>
            </View>
          </View>

          <View style={styles.statRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`ออเดอร์รอตรวจสลิป ${metrics?.verifyingSlipCount ?? 0} รายการ`}
              onPress={() =>
                router.push({ pathname: '/admin/orders', params: { status: 'verifying_slip' } })
              }
              style={[
                styles.statCard,
                WebPointerStyle,
                {
                  backgroundColor:
                    (metrics?.verifyingSlipCount ?? 0) > 0 ? colors.warningSoft : colors.surface,
                  borderColor:
                    (metrics?.verifyingSlipCount ?? 0) > 0 ? colors.warning : colors.border,
                },
              ]}>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                รอตรวจสลิป
              </Text>
              <Text style={[Typography.title, styles.tabular, { color: colors.warning }]}>
                {metrics?.verifyingSlipCount ?? 0}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`ออเดอร์รอแพ็กและจัดส่ง ${metrics?.toFulfillCount ?? 0} รายการ`}
              onPress={() =>
                router.push({ pathname: '/admin/orders', params: { status: 'to_fulfill' } })
              }
              style={[
                styles.statCard,
                WebPointerStyle,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                รอแพ็ก/จัดส่ง
              </Text>
              <Text
                style={[Typography.title, styles.tabular, { color: colors.warmAccent }]}>
                {metrics?.toFulfillCount ?? 0}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`สินค้าเปิดขาย ${metrics?.totalProducts ?? 0} รายการ`}
              onPress={() => router.push('/admin/products')}
              style={[
                styles.statCard,
                WebPointerStyle,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                สินค้าเปิดขาย
              </Text>
              <Text style={[Typography.title, styles.tabular, { color: colors.text }]}>
                {metrics?.totalProducts ?? 0}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Quick Management Navigation */}
        <View style={styles.menuGroup}>
          {[
            {
              icon: 'shirt-outline' as const,
              title: 'จัดการสินค้าและสต็อก',
              subtitle: 'เพิ่ม/แก้ไขสินค้า อัปโหลดรูป จัดการตัวเลือกสี ไซส์ และจำนวนสต็อก',
              onPress: () => router.push('/admin/products'),
            },
            {
              icon: 'cube-outline' as const,
              title: 'จัดการออเดอร์และการจัดส่ง',
              subtitle: 'ตรวจสอบยอดชำระ กดแพ็กสินค้า ใส่เลขพัสดุ และแจ้งเตือนลูกค้าแบบ Realtime',
              onPress: () => router.push('/admin/orders'),
            },
            {
              icon: 'pricetags-outline' as const,
              title: 'คูปอง แบนเนอร์ และตั้งค่าร้าน',
              subtitle: 'สร้างโค้ดส่วนลด แก้ไขแบนเนอร์หน้าแรก ปรับค่าส่งและช่องทางติดต่อร้าน',
              onPress: () => router.push('/admin/promotions'),
            },
          ].map((item) => (
            <Pressable
              key={item.title}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={item.onPress}
              style={[
                styles.navCard,
                WebPointerStyle,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={[styles.navIcon, { backgroundColor: colors.surfaceSubtle }]}>
                <Ionicons name={item.icon} size={22} color={colors.text} />
              </View>
              <View style={styles.flex}>
                <Text style={[Typography.bodyBold, { color: colors.text }]}>{item.title}</Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {item.subtitle}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>

        {/* Low Stock Alerts */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.lowStockHeader}>
            <View style={styles.rowCenter}>
              <Ionicons name="warning-outline" size={18} color={colors.warning} />
              <Text style={[Typography.bodyBold, { color: colors.text }]}>
                แจ้งเตือนสต็อกใกล้หมด (≤ 5 ชิ้น)
              </Text>
            </View>
            <Badge
              label={`${metrics?.lowStockVariants.length ?? 0} รายการ`}
              tone={(metrics?.lowStockVariants.length ?? 0) > 0 ? 'warning' : 'success'}
            />
          </View>

          {!metrics?.lowStockVariants.length ? (
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              สต็อกสินค้าทุกรายการอยู่ในระดับปกติ
            </Text>
          ) : (
            metrics.lowStockVariants.map((item) => (
              <Pressable
                key={item.variantId}
                accessibilityRole="button"
                accessibilityLabel={`แก้ไขสต็อก ${item.productName} ${item.colorName} ${item.size}`}
                onPress={() => router.push(`/admin/products/${item.productId}`)}
                style={[styles.lowStockRow, WebPointerStyle, { borderTopColor: colors.border }]}>
                {item.imageUrl ? (
                  <Image
                    source={{ uri: item.imageUrl }}
                    style={[styles.lowThumb, { backgroundColor: colors.imageCanvas }]}
                    contentFit="cover"
                  />
                ) : null}
                <View style={styles.flex}>
                  <Text style={[Typography.captionBold, { color: colors.text }]} numberOfLines={1}>
                    {item.productName}
                  </Text>
                  <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                    {item.colorName} • {item.size} ({item.sku})
                  </Text>
                </View>
                <Badge
                  label={item.stock <= 0 ? 'หมดสต็อก' : `เหลือ ${item.stock}`}
                  tone={item.stock <= 0 ? 'danger' : 'warning'}
                />
              </Pressable>
            ))
          )}
        </View>
      </View>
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
  kpiGrid: {
    gap: Spacing.twoHalf,
  },
  kpiHero: {
    padding: Spacing.four,
    borderRadius: Radius.lg,
    gap: 6,
  },
  kpiHeroSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.one,
  },
  statRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  statCard: {
    flex: 1,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 4,
  },
  menuGroup: {
    gap: Spacing.two,
  },
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  navIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.twoHalf,
  },
  lowStockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lowStockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  lowThumb: {
    width: 44,
    height: 54,
    borderRadius: Radius.xs,
  },
  flex: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
