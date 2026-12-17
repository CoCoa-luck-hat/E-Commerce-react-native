import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@/components/ui/ToastHost';
import { useAppTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/stores/auth-store';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { colors, scheme } = useAppTheme();
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const initialized = useAuthStore((s) => s.initialized);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (initialized) {
      void SplashScreen.hideAsync();
    }
  }, [initialized]);

  const navTheme =
    scheme === 'dark'
      ? {
          ...DarkTheme,
          colors: {
            ...DarkTheme.colors,
            background: colors.background,
            card: colors.surface,
            text: colors.text,
            border: colors.border,
            primary: colors.accent,
          },
        }
      : {
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            background: colors.background,
            card: colors.surface,
            text: colors.text,
            border: colors.border,
            primary: colors.accent,
          },
        };

  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: colors.background },
          }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="product/[id]" options={{ title: 'รายละเอียดสินค้า' }} />
          <Stack.Screen name="checkout" options={{ title: 'ชำระเงิน' }} />
          <Stack.Screen
            name="payment/[orderId]"
            options={{ title: 'ชำระผ่าน PromptPay QR' }}
          />
          <Stack.Screen name="orders/index" options={{ title: 'คำสั่งซื้อของฉัน' }} />
          <Stack.Screen name="orders/[id]" options={{ title: 'รายละเอียดคำสั่งซื้อ' }} />
          <Stack.Screen name="wishlist" options={{ title: 'รายการโปรด' }} />
          <Stack.Screen name="addresses/index" options={{ title: 'สมุดที่อยู่จัดส่ง' }} />
          <Stack.Screen name="addresses/form" options={{ title: 'ข้อมูลที่อยู่จัดส่ง' }} />
          <Stack.Screen name="notifications" options={{ title: 'การแจ้งเตือน' }} />
          <Stack.Screen name="auth/login" options={{ title: 'เข้าสู่ระบบ' }} />
          <Stack.Screen name="auth/register" options={{ title: 'สมัครสมาชิก' }} />
          <Stack.Screen name="auth/forgot-password" options={{ title: 'ลืมรหัสผ่าน' }} />
          <Stack.Screen name="admin" options={{ headerShown: false }} />
        </Stack>
        <ToastHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
