import { router, Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/EmptyState';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/stores/auth-store';

export default function AdminLayout() {
  const colors = useTheme();
  const user = useAuthStore((s) => s.user);

  if (!user || user.role !== 'admin') {
    return (
      <View style={[styles.guard, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="shield-outline"
          title="จำกัดสิทธิ์เฉพาะเจ้าของร้าน (Admin)"
          description="กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์ผู้ดูแลระบบเพื่อเข้าถึงหน้าจัดการร้านค้า"
          actionLabel="กลับหน้าบัญชี"
          onAction={() => router.replace('/(tabs)/profile')}
        />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
      }}>
      <Stack.Screen name="index" options={{ title: 'หลังร้าน VELA STUDIO' }} />
      <Stack.Screen name="products/index" options={{ title: 'จัดการสินค้าและสต็อก' }} />
      <Stack.Screen name="products/[id]" options={{ title: 'ข้อมูลสินค้า' }} />
      <Stack.Screen name="orders/index" options={{ title: 'จัดการออเดอร์ทั้งหมด' }} />
      <Stack.Screen name="orders/[id]" options={{ title: 'จัดเตรียมและจัดส่งออเดอร์' }} />
      <Stack.Screen name="promotions" options={{ title: 'คูปอง แบนเนอร์ และตั้งค่าร้าน' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  guard: {
    flex: 1,
    justifyContent: 'center',
  },
});
