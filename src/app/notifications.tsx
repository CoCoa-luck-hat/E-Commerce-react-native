import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/ui/EmptyState';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/stores/auth-store';
import { useNotificationStore } from '@/stores/notification-store';
import type { AppNotification } from '@/types/commerce';
import { formatThaiDate } from '@/utils/format';

export default function NotificationsScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const items = useNotificationStore((s) => s.items);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const refresh = useNotificationStore((s) => s.refresh);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);

  useFocusEffect(
    useCallback(() => {
      if (user) void refresh(user.id).catch(() => {});
    }, [user, refresh])
  );

  if (!user) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="notifications-outline"
          title="เข้าสู่ระบบเพื่อดูการแจ้งเตือน"
          description="รับการแจ้งเตือนสถานะชำระเงิน PromptPay และเลขพัสดุแบบเรียลไทม์"
          actionLabel="เข้าสู่ระบบ"
          onAction={() => router.push('/auth/login')}
        />
      </View>
    );
  }

  const handleOpen = async (item: AppNotification) => {
    try {
      if (!item.isRead) {
        await markRead(item.id);
      }
    } catch {
      // Proceed with navigation even if markRead fails
    }
    if (item.orderId) {
      if (item.type === 'admin' && user.role === 'admin') {
        router.push(`/admin/orders/${item.orderId}`);
      } else {
        router.push(`/orders/${item.orderId}`);
      }
    }
  };

  const iconByType: Record<AppNotification['type'], keyof typeof Ionicons.glyphMap> = {
    payment: 'qr-code-outline',
    order: 'cube-outline',
    promo: 'pricetag-outline',
    admin: 'storefront-outline',
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          headerRight: () =>
            unreadCount > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="ทำเครื่องหมายว่าอ่านการแจ้งเตือนทั้งหมดแล้ว"
                onPress={() => void markAllRead(user.id).catch(() => {})}
                hitSlop={10}
                style={WebPointerStyle}>
                <Text style={[Typography.captionBold, { color: colors.warmAccent }]}>
                  อ่านทั้งหมด
                </Text>
              </Pressable>
            ) : null,
        }}
      />

      <View style={styles.innerWrap}>
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom + Spacing.four, Spacing.five) },
          ]}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.isRead ? '' : 'ยังไม่อ่าน '}${item.title} ${item.body}`}
              onPress={() => void handleOpen(item)}
              style={[
                styles.card,
                WebPointerStyle,
                {
                  backgroundColor: item.isRead ? colors.surface : colors.surfaceSubtle,
                  borderColor: item.isRead ? colors.border : colors.borderStrong,
                },
              ]}>
              <View style={[styles.iconBox, { backgroundColor: colors.background }]}>
                <Ionicons name={iconByType[item.type]} size={20} color={colors.text} />
              </View>
              <View style={styles.flex}>
                <View style={styles.titleRow}>
                  <Text style={[Typography.bodyBold, styles.flex, { color: colors.text }]}>
                    {item.title}
                  </Text>
                  {!item.isRead ? (
                    <View style={[styles.unreadDot, { backgroundColor: colors.warmAccent }]} />
                  ) : null}
                </View>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {item.body}
                </Text>
                <Text style={[Typography.micro, { color: colors.textMuted }]}>
                  {formatThaiDate(item.createdAt)}
                </Text>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="notifications-off-outline"
              title="ยังไม่มีการแจ้งเตือน"
              description="เมื่อคุณสั่งซื้อ ชำระเงิน หรือร้านค้าอัปเดตเลขพัสดุ การแจ้งเตือนจะแสดงที่นี่ทันที"
            />
          }
        />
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
  listContent: {
    padding: Spacing.three,
    gap: Spacing.two,
  },
  card: {
    flexDirection: 'row',
    gap: Spacing.twoHalf,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.pill,
  },
  flex: {
    flex: 1,
    gap: 3,
  },
});
