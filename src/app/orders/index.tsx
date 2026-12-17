import { Image } from 'expo-image';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import type { Order } from '@/types/commerce';
import { formatThaiDate, formatTHB, getOrderStatusMeta } from '@/utils/format';

type TabKey = 'all' | 'pending_payment' | 'packing' | 'shipped' | 'delivered' | 'cancelled';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'pending_payment', label: 'รอชำระ' },
  { key: 'packing', label: 'เตรียมจัดส่ง' },
  { key: 'shipped', label: 'กำลังส่ง' },
  { key: 'delivered', label: 'สำเร็จ' },
  { key: 'cancelled', label: 'ยกเลิก' },
];

export default function OrdersListScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.show);
  const params = useLocalSearchParams<{ status?: TabKey }>();

  const [tab, setTab] = useState<TabKey>(params.status ?? 'all');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(
    async (isRefresh = false, isActive?: () => boolean) => {
      if (!user) {
        setOrders([]);
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      try {
        const list = await repository.getOrders(user.id);
        if (isActive && !isActive()) return;
        setOrders(list);
      } catch {
        if (!isActive || isActive()) {
          showToast('ไม่สามารถโหลดประวัติคำสั่งซื้อได้', 'warning');
        }
      } finally {
        if (!isActive || isActive()) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [showToast, user]
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadOrders(false, () => active);
      return () => {
        active = false;
      };
    }, [loadOrders])
  );

  const filtered = orders.filter((o) => {
    if (tab === 'all') return true;
    if (tab === 'pending_payment') {
      return o.status === 'pending_payment' || o.status === 'verifying_slip';
    }
    if (tab === 'packing') {
      return o.status === 'paid' || o.status === 'confirmed' || o.status === 'packing';
    }
    return o.status === tab;
  });

  if (!user) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="receipt-outline"
          title="เข้าสู่ระบบเพื่อดูประวัติคำสั่งซื้อ"
          actionLabel="เข้าสู่ระบบ"
          onAction={() => router.push('/auth/login')}
        />
      </View>
    );
  }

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
                accessibilityRole="tab"
                accessibilityLabel={`คำสั่งซื้อสถานะ ${t.label}`}
                accessibilityState={{ selected: active }}
                onPress={() => setTab(t.key)}
                style={[
                  styles.tabChip,
                  WebPointerStyle,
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
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: Math.max(insets.bottom + Spacing.four, Spacing.five) },
            ]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void loadOrders(true)}
                tintColor={colors.text}
              />
            }
            renderItem={({ item }) => {
              const meta = getOrderStatusMeta(item.status);
              const firstItem = item.items[0];
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`คำสั่งซื้อ ${item.orderNumber} สถานะ ${meta.shortLabel} ยอดสุทธิ ${formatTHB(item.totalAmount)}`}
                  onPress={() => router.push(`/orders/${item.id}`)}
                  style={[
                    styles.card,
                    WebPointerStyle,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}>
                  <View style={styles.cardTop}>
                    <View>
                      <Text style={[Typography.captionBold, { color: colors.text }]}>
                        {item.orderNumber}
                      </Text>
                      <Text style={[Typography.micro, { color: colors.textMuted }]}>
                        {formatThaiDate(item.createdAt)}
                      </Text>
                    </View>
                    <Badge label={meta.shortLabel} tone={meta.tone} />
                  </View>

                  {firstItem ? (
                    <View style={styles.itemPreview}>
                      <Image
                        source={{ uri: firstItem.imageUrl }}
                        style={[styles.thumb, { backgroundColor: colors.imageCanvas }]}
                        contentFit="cover"
                      />
                      <View style={styles.flex}>
                        <Text
                          style={[Typography.bodyBold, { color: colors.text }]}
                          numberOfLines={1}>
                          {firstItem.productName}
                        </Text>
                        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                          {firstItem.variantLabel} × {firstItem.quantity}
                        </Text>
                        {item.items.length > 1 ? (
                          <Text style={[Typography.micro, { color: colors.textMuted }]}>
                            และสินค้าอื่นอีก {item.items.length - 1} รายการ
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  ) : null}

                  <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      ยอดสุทธิ ({item.items.reduce((acc, i) => acc + i.quantity, 0)} ชิ้น)
                    </Text>
                    <Text style={[Typography.subtitle, styles.tabular, { color: colors.text }]}>
                      {formatTHB(item.totalAmount)}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <EmptyState
                icon="receipt-outline"
                title="ยังไม่มีคำสั่งซื้อในหมวดนี้"
                actionLabel="ไปเลือกช้อปสินค้า"
                onAction={() => router.replace('/(tabs)/catalog')}
              />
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
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.twoHalf,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  itemPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  thumb: {
    width: 60,
    height: 76,
    borderRadius: Radius.sm,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  flex: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
