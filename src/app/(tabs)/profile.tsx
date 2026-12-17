import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ContactStoreSheet } from '@/components/commerce/ContactStoreSheet';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useNotificationStore } from '@/stores/notification-store';
import type { ThemePreference } from '@/stores/theme-store';
import { useToastStore } from '@/stores/toast-store';
import { useWishlistStore } from '@/stores/wishlist-store';
import type { Order } from '@/types/commerce';

export default function ProfileScreen() {
  const { colors, mode, setMode } = useAppTheme();
  const user = useAuthStore((s) => s.user);
  const storeSettings = useAuthStore((s) => s.storeSettings);
  const signOut = useAuthStore((s) => s.signOut);
  const wishlistCount = useWishlistStore((s) => s.productIds.length);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const showToast = useToastStore((s) => s.show);

  const [orders, setOrders] = useState<Order[]>([]);
  const [contactOpen, setContactOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (user) {
        void repository
          .getOrders(user.id)
          .then((list) => {
            if (active) setOrders(list);
          })
          .catch(() => {});
      } else {
        setOrders([]);
      }
      return () => {
        active = false;
      };
    }, [user])
  );

  const pendingPayCount = orders.filter(
    (o) => o.status === 'pending_payment' || o.status === 'verifying_slip'
  ).length;
  const packingCount = orders.filter((o) =>
    ['paid', 'confirmed', 'packing'].includes(o.status)
  ).length;
  const shippedCount = orders.filter((o) => o.status === 'shipped').length;
  const deliveredCount = orders.filter((o) => o.status === 'delivered').length;

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await signOut();
      showToast('ออกจากระบบเรียบร้อยแล้ว', 'default');
    } catch {
      showToast('ไม่สามารถออกจากระบบได้ กรุณาลองใหม่', 'danger');
    } finally {
      setLoggingOut(false);
    }
  };

  const themeOptions: {
    value: ThemePreference;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    { value: 'system', label: 'ตามระบบ', icon: 'phone-portrait-outline' },
    { value: 'light', label: 'สว่าง', icon: 'sunny-outline' },
    { value: 'dark', label: 'มืด', icon: 'moon-outline' },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.innerWrap}>
          <View style={styles.headerRow}>
            <Text style={[Typography.title, { color: colors.text }]}>บัญชีของฉัน</Text>
          </View>

          {/* User Profile Card / Guest Sign-In Card */}
          {user ? (
            <View
              style={[
                styles.profileCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
                <Text style={[Typography.subtitle, { color: colors.accentText }]}>
                  {(user.fullName || user.email).slice(0, 1).toUpperCase()}
                </Text>
              </View>
              <View style={styles.flex}>
                <View style={styles.nameRow}>
                  <Text style={[Typography.subtitle, styles.flexShrink, { color: colors.text }]} numberOfLines={1}>
                    {user.fullName || `สมาชิก ${storeSettings.storeName}`}
                  </Text>
                  <Badge
                    label={user.role === 'admin' ? 'เจ้าของร้าน' : 'สมาชิก'}
                    tone={user.role === 'admin' ? 'accent' : 'neutral'}
                  />
                </View>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {user.email}
                </Text>
                {user.phone ? (
                  <Text style={[Typography.caption, { color: colors.textMuted }]}>
                    {user.phone}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.guestCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[Typography.subtitle, { color: colors.text }]}>
                ยินดีต้อนรับสู่ {storeSettings.storeName}
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                เข้าสู่ระบบเพื่อสั่งซื้อสินค้า ติดตามสถานะพัสดุ บันทึกรายการโปรด และจัดการสมุดที่อยู่
              </Text>
              <View style={styles.guestBtns}>
                <Button
                  label="เข้าสู่ระบบ"
                  onPress={() => router.push('/auth/login')}
                  style={styles.flex}
                />
                <Button
                  label="สมัครสมาชิก"
                  variant="outline"
                  onPress={() => router.push('/auth/register')}
                  style={styles.flex}
                />
              </View>
            </View>
          )}

          {/* Store Admin Mode Entry (Role-Gated) */}
          {user?.role === 'admin' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="เปิดโหมดจัดการร้านค้า Admin Mode"
              onPress={() => router.push('/admin')}
              style={[styles.adminBanner, WebPointerStyle, { backgroundColor: colors.accent }]}>
              <View style={styles.adminLeft}>
                <View style={[styles.adminIconWrap, { backgroundColor: colors.accentText }]}>
                  <Ionicons name="storefront" size={22} color={colors.accent} />
                </View>
                <View style={styles.flex}>
                  <Text style={[Typography.bodyBold, { color: colors.accentText }]}>
                    จัดการร้านค้า (Admin Mode)
                  </Text>
                  <Text style={[Typography.caption, { color: colors.accentText, opacity: 0.84 }]}>
                    แดชบอร์ดยอดขาย • ตรวจสลิป • สินค้า/สต็อก • ตั้งค่าพร้อมเพย์และธนาคาร
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.accentText} />
            </Pressable>
          ) : null}

          {/* Quick Order Status Bar */}
          {user ? (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.cardHeader}>
                <Text style={[Typography.bodyBold, { color: colors.text }]}>คำสั่งซื้อของฉัน</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="ดูคำสั่งซื้อทั้งหมด"
                  hitSlop={10}
                  onPress={() => router.push('/orders')}
                  style={WebPointerStyle}>
                  <Text style={[Typography.captionBold, { color: colors.warmAccent }]}>
                    ดูทั้งหมด →
                  </Text>
                </Pressable>
              </View>
              <View style={styles.orderStatsRow}>
                {[
                  {
                    label: 'รอชำระ/สลิป',
                    count: pendingPayCount,
                    tab: 'pending_payment',
                    icon: 'qr-code-outline' as const,
                  },
                  {
                    label: 'เตรียมจัดส่ง',
                    count: packingCount,
                    tab: 'packing',
                    icon: 'cube-outline' as const,
                  },
                  {
                    label: 'กำลังส่ง',
                    count: shippedCount,
                    tab: 'shipped',
                    icon: 'bicycle-outline' as const,
                  },
                  {
                    label: 'สำเร็จ',
                    count: deliveredCount,
                    tab: 'delivered',
                    icon: 'checkmark-circle-outline' as const,
                  },
                ].map((stat) => (
                  <Pressable
                    key={stat.tab}
                    accessibilityRole="button"
                    accessibilityLabel={`คำสั่งซื้อสถานะ ${stat.label} ${stat.count} รายการ`}
                    onPress={() =>
                      router.push({ pathname: '/orders', params: { status: stat.tab } })
                    }
                    style={[styles.orderStatItem, WebPointerStyle]}>
                    <View style={[styles.statIconBox, { backgroundColor: colors.surfaceSubtle }]}>
                      <Ionicons name={stat.icon} size={20} color={colors.text} />
                      {stat.count > 0 ? (
                        <View style={[styles.statBadge, { backgroundColor: colors.warmAccent }]}>
                          <Text style={[styles.statBadgeText, { color: colors.warmAccentText }]}>
                            {stat.count}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                      {stat.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {/* Menu List */}
          <View
            style={[
              styles.card,
              styles.menuCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            {[
              {
                icon: 'heart-outline' as const,
                label: 'รายการโปรด (Wishlist)',
                right: wishlistCount > 0 ? `${wishlistCount} รายการ` : undefined,
                onPress: () => router.push('/wishlist'),
              },
              {
                icon: 'location-outline' as const,
                label: 'สมุดที่อยู่จัดส่ง',
                onPress: () => {
                  if (!user) {
                    router.push('/auth/login');
                    return;
                  }
                  router.push('/addresses');
                },
              },
              {
                icon: 'notifications-outline' as const,
                label: 'การแจ้งเตือน',
                right: unreadCount > 0 ? `${unreadCount} ใหม่` : undefined,
                onPress: () => router.push('/notifications'),
              },
              {
                icon: 'chatbubble-ellipses-outline' as const,
                label: 'ติดต่อร้านค้า (LINE / โทร / อีเมล)',
                onPress: () => setContactOpen(true),
              },
            ].map((item, idx, arr) => (
              <Pressable
                key={item.label}
                accessibilityRole="button"
                accessibilityLabel={item.right ? `${item.label} ${item.right}` : item.label}
                onPress={item.onPress}
                style={[
                  styles.menuRow,
                  WebPointerStyle,
                  idx < arr.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                ]}>
                <Ionicons name={item.icon} size={20} color={colors.text} />
                <Text style={[Typography.body, styles.flex, { color: colors.text }]}>
                  {item.label}
                </Text>
                {item.right ? (
                  <Text style={[Typography.captionBold, { color: colors.warmAccent }]}>
                    {item.right}
                  </Text>
                ) : null}
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>

          {/* Theme Switcher */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>โหมดการแสดงผล</Text>
            <View style={styles.themeRow}>
              {themeOptions.map((opt) => {
                const active = mode === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="button"
                    accessibilityLabel={`โหมดการแสดงผล ${opt.label}`}
                    accessibilityState={{ selected: active }}
                    onPress={() => void setMode(opt.value)}
                    style={[
                      styles.themeBtn,
                      WebPointerStyle,
                      {
                        backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}>
                    <Ionicons
                      name={opt.icon}
                      size={16}
                      color={active ? colors.accentText : colors.text}
                    />
                    <Text
                      style={[
                        Typography.captionBold,
                        { color: active ? colors.accentText : colors.text },
                      ]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {user ? (
            <Button
              label="ออกจากระบบ"
              variant="outline"
              loading={loggingOut}
              onPress={() => void handleLogout()}
              fullWidth
            />
          ) : null}
        </View>
      </ScrollView>

      <ContactStoreSheet visible={contactOpen} onClose={() => setContactOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  guestCard: {
    padding: Spacing.four,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.twoHalf,
  },
  guestBtns: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  adminBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.three,
    borderRadius: Radius.lg,
    gap: Spacing.two,
  },
  adminLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    flex: 1,
  },
  adminIconWrap: {
    width: 42,
    height: 42,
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
  menuCard: {
    padding: 0,
    gap: 0,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    paddingHorizontal: Spacing.three,
    paddingVertical: 15,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  orderStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: Spacing.one,
  },
  orderStatItem: {
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  statIconBox: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  statBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  statBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  themeRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  flex: {
    flex: 1,
  },
  flexShrink: {
    flexShrink: 1,
  },
});
