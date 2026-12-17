import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MaxContentWidth, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import { isValidThaiPhone, isValidThaiPostalCode } from '@/utils/format';

export default function AddressFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const colors = useTheme();
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.show);

  const [recipientName, setRecipientName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [addressLine, setAddressLine] = useState('');
  const [subdistrict, setSubdistrict] = useState('');
  const [district, setDistrict] = useState('');
  const [province, setProvince] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [isDefault, setIsDefault] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id || !user) return;
    void repository.getAddresses(user.id).then((list) => {
      const found = list.find((a) => a.id === id);
      if (found) {
        setRecipientName(found.recipientName);
        setPhone(found.phone);
        setAddressLine(found.addressLine);
        setSubdistrict(found.subdistrict);
        setDistrict(found.district);
        setProvince(found.province);
        setPostalCode(found.postalCode);
        setIsDefault(found.isDefault);
      }
    });
  }, [id, user]);

  const handleSave = async () => {
    if (!user) return;
    if (!recipientName.trim() || !addressLine.trim() || !subdistrict.trim() || !district.trim() || !province.trim()) {
      showToast('กรุณากรอกข้อมูลที่อยู่ให้ครบทุกช่อง', 'warning');
      return;
    }
    if (!isValidThaiPhone(phone)) {
      showToast('กรุณากรอกเบอร์โทรศัพท์ไทยให้ถูกต้อง (เช่น 0891234567)', 'warning');
      return;
    }
    if (!isValidThaiPostalCode(postalCode)) {
      showToast('กรุณากรอกรหัสไปรษณีย์ 5 หลักให้ถูกต้อง', 'warning');
      return;
    }

    setSaving(true);
    try {
      await repository.upsertAddress(user.id, {
        id,
        recipientName,
        phone,
        addressLine,
        subdistrict,
        district,
        province,
        postalCode,
        isDefault,
      });
      showToast('บันทึกที่อยู่จัดส่งเรียบร้อยแล้ว', 'success');
      router.back();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled">
      <View style={styles.innerWrap}>
        <Input
          label="ชื่อ-นามสกุลผู้รับ"
          placeholder="เช่น พิมพ์ชนก วัฒนากูล"
          value={recipientName}
          onChangeText={setRecipientName}
        />
        <Input
          label="เบอร์โทรศัพท์"
          placeholder="เช่น 0891234567"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
        />
        <Input
          label="บ้านเลขที่ / อาคาร / ซอย / ถนน"
          placeholder="เช่น 88/14 คอนโด เดอะ พาร์ค ซอยสุขุมวิท 24"
          multiline
          value={addressLine}
          onChangeText={setAddressLine}
        />
        <View style={styles.row}>
          <Input
            containerStyle={styles.half}
            label="แขวง / ตำบล"
            placeholder="เช่น คลองตัน"
            value={subdistrict}
            onChangeText={setSubdistrict}
          />
          <Input
            containerStyle={styles.half}
            label="เขต / อำเภอ"
            placeholder="เช่น คลองเตย"
            value={district}
            onChangeText={setDistrict}
          />
        </View>
        <View style={styles.row}>
          <Input
            containerStyle={styles.half}
            label="จังหวัด"
            placeholder="เช่น กรุงเทพมหานคร"
            value={province}
            onChangeText={setProvince}
          />
          <Input
            containerStyle={styles.half}
            label="รหัสไปรษณีย์"
            placeholder="เช่น 10110"
            keyboardType="numeric"
            maxLength={5}
            value={postalCode}
            onChangeText={setPostalCode}
          />
        </View>

        <View
          style={[
            styles.switchRow,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[Typography.bodyBold, { color: colors.text }]}>
            ตั้งเป็นที่อยู่จัดส่งหลัก
          </Text>
          <Switch
            value={isDefault}
            onValueChange={setIsDefault}
            trackColor={{ false: colors.borderStrong, true: colors.accent }}
          />
        </View>

        <Button
          label={id ? 'บันทึกการแก้ไขที่อยู่' : 'บันทึกที่อยู่ใหม่'}
          loading={saving}
          onPress={handleSave}
          fullWidth
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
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
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  half: {
    flex: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
});
