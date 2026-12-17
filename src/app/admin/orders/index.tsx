import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { MaxContentWidth, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import type { Order } from '@/types/commerce';
import { formatThaiDate, formatTHB, getOrderStatusMeta } from '@/utils/format';

type AdminOrderTab =
  | 'all'
  | 'verifying_slip'
  | 'to_fulfill'
  | 'pending_payment'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

const TABS: { key: AdminOrderTab; label: string }[] = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'verifying_slip', label: 'รอตรวจสลิป' },
  { key: 'to_fulfill', label: 'รอแพ็ก/จัดส่ง' },
  { key: 'pending_payment', label: 'รอชำระ QR' },
  { key: 'shipped', label: 'จัดส่งแล้ว' },
  { key: 'delivered', label: 'สำเร็จ' },
  { key: 'cancelled', label: 'ยกเลิก' },
];

export default function AdminOrdersScreen() {
  const colors = useTheme();
  const params = useLocalSearchParams<{ status?: AdminOrderTab }>();
  const [tab, setTab] = useState<AdminOrderTab>(params.status ?? 'all');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const list = await repository.getAllOrdersAdmin();
      setOrders(list);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const filtered = orders.filter((o) => {
    if (tab === 'all') return true;
    if (tab === 'to_fulfill') {
      return o.status === 'paid' || o.status === 'confirmed' || o.status === 'packing';
    }
    return o.status === tab;
  });

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.innerWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabRow}
          style={styles.tabScroll}>
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: active ? colors.accent : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    Typography.captionBold,
                    { color: active ? colors.accentText : colors.text },
                  ]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.text} />
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => load(true)}
                tintColor={colors.text}
              />
            }
            renderItem={({ item }) => {
              const meta = getOrderStatusMeta(item.status);
              return (
                <Pressable
                  onPress={() => router.push(`/admin/orders/${item.id}`)}
                  style={[
                    styles.card,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}>
                  <View style={styles.rowBetween}>
                    <View>
                      <Text style={[Typography.bodyBold, { color: colors.text }]}>
                        {item.orderNumber}
                      </Text>
                      <Text style={[Typography.micro, { color: colors.textMuted }]}>
                        {formatThaiDate(item.createdAt)}
                      </Text>
                    </View>
                    <Badge label={meta.label} tone={meta.tone} />
                  </View>

                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    ผู้รับ: {item.shippingAddress.recipientName} • {item.shippingAddress.phone}
                  </Text>

                  <View style={[styles.footer, { borderTopColor: colors.border }]}>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      {item.paymentMethod === 'promptpay' ? 'PromptPay' : 'COD'} •{' '}
                      {item.items.reduce((s, i) => s + i.quantity, 0)} ชิ้น
                    </Text>
                    <Text style={[Typography.subtitle, styles.tabular, { color: colors.text }]}>
                      {formatTHB(item.totalAmount)}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <EmptyState icon="cube-outline" title="ไม่มีคำสั่งซื้อในสถานะนี้" />
            }
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
  },
  innerWrap: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabScroll: {
    flexGrow: 0,
  },
  tabRow: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.twoHalf,
    gap: Spacing.two,
  },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  listContent: {
    padding: Spacing.three,
    gap: Spacing.twoHalf,
    paddingBottom: Spacing.five,
  },
  card: {
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.two,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
