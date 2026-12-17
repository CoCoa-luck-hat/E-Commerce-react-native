import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MaxContentWidth, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';

export default function RegisterScreen() {
  const colors = useTheme();
  const params = useLocalSearchParams<{ next?: string }>();
  const signUp = useAuthStore((s) => s.signUp);
  const showToast = useToastStore((s) => s.show);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || !password) {
      showToast('กรุณากรอกข้อมูลให้ครบถ้วน', 'warning');
      return;
    }
    if (password.length < 6) {
      showToast('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร', 'warning');
      return;
    }
    if (password !== confirmPassword) {
      showToast('รหัสผ่านทั้งสองช่องไม่ตรงกัน', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      await signUp({ email, password, fullName, phone });
      showToast('สมัครสมาชิกเรียบร้อยแล้ว!', 'success');
      if (params.next === '/checkout') {
        router.replace('/checkout');
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'สมัครสมาชิกไม่สำเร็จ', 'danger', 4000);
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
        <View style={styles.hero}>
          <Text style={[Typography.micro, { color: colors.warmAccent }]}>CREATE ACCOUNT</Text>
          <Text style={[Typography.display, { color: colors.text }]}>สมัครสมาชิก VELA STUDIO</Text>
          <Text style={[Typography.body, { color: colors.textSecondary }]}>
            รับสิทธิพิเศษส่วนลด WELCOME10 และติดตามคำสั่งซื้อได้ทุกที่
          </Text>
        </View>

        <View style={styles.form}>
          <Input
            label="ชื่อ-นามสกุล"
            placeholder="เช่น พิมพ์ชนก วัฒนากูล"
            value={fullName}
            onChangeText={setFullName}
          />
          <Input
            label="เบอร์โทรศัพท์"
            placeholder="0891234567"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
          />
          <Input
            label="อีเมล"
            placeholder="name@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <Input
            label="รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)"
            placeholder="ตั้งรหัสผ่าน"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <Input
            label="ยืนยันรหัสผ่าน"
            placeholder="กรอกรหัสผ่านอีกครั้ง"
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />

          <Button label="สมัครสมาชิก" loading={submitting} onPress={handleRegister} fullWidth />
        </View>

        <View style={styles.footerRow}>
          <Text style={[Typography.body, { color: colors.textSecondary }]}>มีบัญชีอยู่แล้ว?</Text>
          <Pressable
            onPress={() =>
              router.replace({ pathname: '/auth/login', params: { next: params.next } })
            }
            hitSlop={8}>
            <Text style={[Typography.bodyBold, { color: colors.warmAccent }]}>เข้าสู่ระบบ</Text>
          </Pressable>
        </View>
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
    gap: Spacing.four,
  },
  hero: {
    gap: 6,
  },
  form: {
    gap: Spacing.three,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
});
