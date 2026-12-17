import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { KeyboardScreen } from '@/components/ui/KeyboardScreen';
import { MaxContentWidth, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';

export default function LoginScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ next?: string }>();
  const signIn = useAuthStore((s) => s.signIn);
  const storeName = useAuthStore((s) => s.storeSettings.storeName);
  const showToast = useToastStore((s) => s.show);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (submitting) return;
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
    <KeyboardScreen style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing.four, Spacing.five) },
        ]}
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
              autoComplete="email"
              textContentType="emailAddress"
              keyboardType="email-address"
              returnKeyType="next"
              value={email}
              onChangeText={setEmail}
            />
            <Input
              label="รหัสผ่าน"
              placeholder="กรอกรหัสผ่าน"
              secureTextEntry={!showPassword}
              autoComplete="password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={() => void handleLogin()}
              value={password}
              onChangeText={setPassword}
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

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ลืมรหัสผ่าน"
              onPress={() => router.push('/auth/forgot-password')}
              style={[styles.forgotLink, WebPointerStyle]}
              hitSlop={10}>
              <Text style={[Typography.captionBold, { color: colors.textSecondary }]}>
                ลืมรหัสผ่าน?
              </Text>
            </Pressable>

            <Button
              label="เข้าสู่ระบบ"
              loading={submitting}
              onPress={() => void handleLogin()}
              fullWidth
            />
          </View>

          <View style={styles.footerRow}>
            <Text style={[Typography.body, { color: colors.textSecondary }]}>
              ยังไม่มีบัญชีสมาชิก?
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ไปหน้าสมัครสมาชิก"
              onPress={() =>
                router.replace({ pathname: '/auth/register', params: { next: params.next } })
              }
              hitSlop={10}
              style={WebPointerStyle}>
              <Text style={[Typography.bodyBold, { color: colors.warmAccent }]}>สมัครสมาชิก</Text>
            </Pressable>
          </View>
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
