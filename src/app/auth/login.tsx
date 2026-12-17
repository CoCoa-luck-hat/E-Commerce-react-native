import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MaxContentWidth, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';

export default function LoginScreen() {
  const colors = useTheme();
  const params = useLocalSearchParams<{ next?: string }>();
  const signIn = useAuthStore((s) => s.signIn);
  const storeName = useAuthStore((s) => s.storeSettings.storeName);
  const showToast = useToastStore((s) => s.show);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      showToast('กรุณากรอกอีเมลและรหัสผ่าน', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const signedIn = await signIn(email, password);
      showToast('เข้าสู่ระบบสำเร็จ', 'success');
      if (params.next === '/checkout') {
        router.replace('/checkout');
      } else if (signedIn.role === 'admin') {
        router.replace('/admin');
      } else if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ', 'danger', 4000);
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
          <Text style={[Typography.micro, { color: colors.warmAccent }]}>{storeName}</Text>
          <Text style={[Typography.display, { color: colors.text }]}>เข้าสู่ระบบ</Text>
          <Text style={[Typography.body, { color: colors.textSecondary }]}>
            เข้าสู่ระบบด้วยบัญชีสมาชิกหรือบัญชีเจ้าของร้านของคุณ
          </Text>
        </View>

        <View style={styles.form}>
          <Input
            label="อีเมล"
            placeholder="name@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <Input
            label="รหัสผ่าน"
            placeholder="กรอกรหัสผ่าน"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <Pressable
            onPress={() => router.push('/auth/forgot-password')}
            style={styles.forgotLink}
            hitSlop={8}>
            <Text style={[Typography.captionBold, { color: colors.textSecondary }]}>
              ลืมรหัสผ่าน?
            </Text>
          </Pressable>

          <Button label="เข้าสู่ระบบ" loading={submitting} onPress={handleLogin} fullWidth />
        </View>

        <View style={styles.footerRow}>
          <Text style={[Typography.body, { color: colors.textSecondary }]}>
            ยังไม่มีบัญชีสมาชิก?
          </Text>
          <Pressable
            onPress={() =>
              router.replace({ pathname: '/auth/register', params: { next: params.next } })
            }
            hitSlop={8}>
            <Text style={[Typography.bodyBold, { color: colors.warmAccent }]}>สมัครสมาชิก</Text>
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
  forgotLink: {
    alignSelf: 'flex-end',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
});
