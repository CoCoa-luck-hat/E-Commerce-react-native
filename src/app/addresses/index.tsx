import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { MaxContentWidth, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import type { Address } from '@/types/commerce';

export default function AddressesScreen() {
  const colors = useTheme();
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.show);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const list = await repository.getAddresses(user.id);
      setAddresses(list);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void load();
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
    await repository.setDefaultAddress(user.id, addressId);
    showToast('ตั้งเป็นที่อยู่หลักแล้ว', 'success');
    await load();
  };

  const handleDelete = (addressId: string) => {
    Alert.alert('ลบที่อยู่นี้?', 'ต้องการลบที่อยู่จัดส่งรายการนี้ออกจากสมุดที่อยู่หรือไม่', [
      { text: 'ยกเลิก', style: 'cancel' },
      {
        text: 'ลบที่อยู่',
        style: 'destructive',
        onPress: async () => {
          await repository.deleteAddress(user.id, addressId);
          showToast('ลบที่อยู่เรียบร้อยแล้ว', 'default');
          await load();
        },
      },
    ]);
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
                    <Pressable onPress={() => handleSetDefault(item.id)} hitSlop={6}>
                      <Text style={[Typography.captionBold, { color: colors.warmAccent }]}>
                        ตั้งเป็นที่อยู่หลัก
                      </Text>
                    </Pressable>
                  ) : (
                    <View />
                  )}

                  <View style={styles.rightActions}>
                    <Pressable
                      onPress={() =>
                        router.push({ pathname: '/addresses/form', params: { id: item.id } })
                      }
                      style={styles.iconAction}
                      hitSlop={6}>
                      <Ionicons name="create-outline" size={16} color={colors.text} />
                      <Text style={[Typography.captionBold, { color: colors.text }]}>แก้ไข</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleDelete(item.id)}
                      style={styles.iconAction}
                      hitSlop={6}>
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
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}>
          <Button
            label="เพิ่มที่อยู่จัดส่งใหม่"
            onPress={() => router.push('/addresses/form')}
            fullWidth
          />
        </View>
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
