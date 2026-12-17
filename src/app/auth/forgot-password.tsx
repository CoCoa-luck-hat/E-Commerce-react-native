import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { KeyboardScreen } from '@/components/ui/KeyboardScreen';
import { MaxContentWidth, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useToastStore } from '@/stores/toast-store';

export default function ForgotPasswordScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const showToast = useToastStore((s) => s.show);
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleReset = async () => {
    if (submitting) return;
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
    <KeyboardScreen style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing.four, Spacing.five) },
        ]}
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
            autoComplete="email"
            textContentType="emailAddress"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <Input
            label="รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)"
            placeholder="กรอกรหัสผ่านใหม่"
            secureTextEntry={!showPassword}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={() => void handleReset()}
            value={newPassword}
            onChangeText={setNewPassword}
            rightSlot={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={10}
                style={WebPointerStyle}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={colors.textSecondary}
                />
              </Pressable>
            }
          />

          <Button
            label="ยืนยันเปลี่ยนรหัสผ่าน"
            loading={submitting}
            onPress={() => void handleReset()}
            fullWidth
          />
        </View>
      </ScrollView>
    </KeyboardScreen>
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
