import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MaxContentWidth, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useToastStore } from '@/stores/toast-store';

export default function ForgotPasswordScreen() {
  const colors = useTheme();
  const showToast = useToastStore((s) => s.show);
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleReset = async () => {
    if (!email.trim()) {
      showToast('กรุณากรอกอีเมลที่ใช้สมัครสมาชิก', 'warning');
      return;
    }
    if (newPassword.length < 6) {
      showToast('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await repository.resetPassword(email, newPassword);
      showToast('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว กรุณาเข้าสู่ระบบใหม่', 'success', 3500);
      router.back();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ไม่พบอีเมลนี้ในระบบ', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled">
      <View style={styles.innerWrap}>
        <Text style={[Typography.title, { color: colors.text }]}>ตั้งรหัสผ่านใหม่</Text>
        <Text style={[Typography.body, { color: colors.textSecondary }]}>
          กรอกอีเมลที่ลงทะเบียนไว้และกำหนดรหัสผ่านใหม่ของคุณ
        </Text>

        <Input
          label="อีเมล"
          placeholder="name@example.com"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <Input
          label="รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)"
          placeholder="กรอกรหัสผ่านใหม่"
          secureTextEntry
          value={newPassword}
          onChangeText={setNewPassword}
        />

        <Button
          label="ยืนยันเปลี่ยนรหัสผ่าน"
          loading={submitting}
          onPress={handleReset}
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
    padding: Spacing.four,
    alignItems: 'center',
  },
  innerWrap: {
    width: '100%',
    maxWidth: Math.min(MaxContentWidth, 480),
    gap: Spacing.three,
  },
});
