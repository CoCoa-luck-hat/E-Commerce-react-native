import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { EmptyState } from '@/components/ui/EmptyState';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import type { Address } from '@/types/commerce';

export default function AddressesScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.show);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (isActive?: () => boolean) => {
      if (!user) {
        if (!isActive || isActive()) setLoading(false);
        return;
      }
      try {
        const list = await repository.getAddresses(user.id);
        if (isActive && !isActive()) return;
        setAddresses(list);
      } catch {
        if (!isActive || isActive()) showToast('ไม่สามารถโหลดสมุดที่อยู่ได้', 'warning');
      } finally {
        if (!isActive || isActive()) setLoading(false);
      }
    },
    [showToast, user]
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void load(() => active);
      return () => {
        active = false;
      };
    }, [load])
  );

  if (!user) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="location-outline"
          title="กรุณาเข้าสู่ระบบ"
          actionLabel="เข้าสู่ระบบ"
          onAction={() => router.replace('/auth/login')}
        />
      </View>
    );
  }

  const handleSetDefault = async (addressId: string) => {
    try {
      await repository.setDefaultAddress(user.id, addressId);
      showToast('ตั้งเป็นที่อยู่หลักแล้ว', 'success');
      await load();
    } catch {
      showToast('ไม่สามารถตั้งเป็นที่อยู่หลักได้', 'danger');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId || deleting) return;
    setDeleting(true);
    try {
      await repository.deleteAddress(user.id, deleteTargetId);
      setDeleteTargetId(null);
      showToast('ลบที่อยู่เรียบร้อยแล้ว', 'default');
      await load();
    } catch {
      showToast('ไม่สามารถลบที่อยู่ได้', 'danger');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.innerWrap}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.text} />
          </View>
        ) : (
          <FlatList
            data={addresses}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                <View style={styles.topRow}>
                  <Text style={[Typography.bodyBold, styles.flex, { color: colors.text }]}>
                    {item.recipientName}
                  </Text>
                  {item.isDefault ? <Badge label="ที่อยู่หลัก" tone="accent" /> : null}
                </View>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  โทร. {item.phone}
                </Text>
                <Text style={[Typography.body, { color: colors.textSecondary }]}>
                  {item.addressLine} ต.{item.subdistrict} อ.{item.district} จ.{item.province}{' '}
                  {item.postalCode}
                </Text>

                <View style={[styles.actionsRow, { borderTopColor: colors.border }]}>
                  {!item.isDefault ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`ตั้งที่อยู่ของ ${item.recipientName} เป็นที่อยู่หลัก`}
                      onPress={() => void handleSetDefault(item.id)}
                      hitSlop={10}
                      style={WebPointerStyle}>
                      <Text style={[Typography.captionBold, { color: colors.warmAccent }]}>
                        ตั้งเป็นที่อยู่หลัก
                      </Text>
                    </Pressable>
                  ) : (
                    <View />
                  )}

                  <View style={styles.rightActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`แก้ไขที่อยู่ของ ${item.recipientName}`}
                      onPress={() =>
                        router.push({ pathname: '/addresses/form', params: { id: item.id } })
                      }
                      style={[styles.iconAction, WebPointerStyle]}
                      hitSlop={10}>
                      <Ionicons name="create-outline" size={16} color={colors.text} />
                      <Text style={[Typography.captionBold, { color: colors.text }]}>แก้ไข</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`ลบที่อยู่ของ ${item.recipientName}`}
                      onPress={() => setDeleteTargetId(item.id)}
                      style={[styles.iconAction, WebPointerStyle]}
                      hitSlop={10}>
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                      <Text style={[Typography.captionBold, { color: colors.danger }]}>ลบ</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            )}
            ListEmptyComponent={
              <EmptyState
                icon="location-outline"
                title="ยังไม่มีที่อยู่จัดส่ง"
                description="เพิ่มที่อยู่จัดส่งไว้ล่วงหน้าเพื่อให้ชำระเงินได้รวดเร็วในครั้งถัดไป"
              />
            }
          />
        )}

        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom + Spacing.two, Spacing.four),
            },
          ]}>
          <Button
            label="เพิ่มที่อยู่จัดส่งใหม่"
            onPress={() => router.push('/addresses/form')}
            fullWidth
          />
        </View>
      </View>

      <ConfirmModal
        visible={Boolean(deleteTargetId)}
        title="ลบที่อยู่นี้?"
        message="ต้องการลบที่อยู่จัดส่งรายการนี้ออกจากสมุดที่อยู่หรือไม่"
        confirmLabel="ลบที่อยู่"
        cancelLabel="ยกเลิก"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTargetId(null)}
      />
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
    gap: Spacing.twoHalf,
    paddingBottom: Spacing.five,
  },
  card: {
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 6,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.two,
    marginTop: Spacing.one,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rightActions: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  iconAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  footer: {
    padding: Spacing.three,
    paddingBottom: Spacing.four,
    borderTopWidth: 1,
  },
  flex: {
    flex: 1,
  },
});
