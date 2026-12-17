import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProductCard } from '@/components/commerce/ProductCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { getResponsiveColumns, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import { useWishlistStore } from '@/stores/wishlist-store';
import type { Product } from '@/types/commerce';

export default function WishlistScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const user = useAuthStore((s) => s.user);
  const wishlistIds = useWishlistStore((s) => s.productIds);
  const showToast = useToastStore((s) => s.show);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const numColumns = getResponsiveColumns(windowWidth);
  const containerWidth = Math.min(windowWidth, MaxContentWidth);
  const cardWidth = Math.floor(
    (containerWidth - Spacing.three * 2 - Spacing.twoHalf * (numColumns - 1)) / numColumns
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function load() {
        setLoading(true);
        try {
          const all = await repository.getProducts();
          if (active) setProducts(all);
        } catch {
          if (active) showToast('ไม่สามารถโหลดรายการโปรดได้', 'warning');
        } finally {
          if (active) setLoading(false);
        }
      }
      void load();
      return () => {
        active = false;
      };
    }, [showToast])
  );

  if (!user) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="heart-outline"
          title="เข้าสู่ระบบเพื่อดูรายการโปรด"
          description="บันทึกสินค้าที่ชอบไว้กลับมาดูและเลือกซื้อภายหลังได้ง่ายๆ"
          actionLabel="เข้าสู่ระบบ"
          onAction={() => router.push('/auth/login')}
        />
      </View>
    );
  }

  const savedProducts = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.innerWrap}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.text} />
          </View>
        ) : (
          <FlatList
            key={`wishlist-grid-${numColumns}`}
            data={savedProducts}
            keyExtractor={(item) => item.id}
            numColumns={numColumns}
            columnWrapperStyle={styles.columnWrap}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: Math.max(insets.bottom + Spacing.four, Spacing.five) },
            ]}
            renderItem={({ item, index }) => (
              <View style={{ width: cardWidth }}>
                <ProductCard product={item} width={cardWidth} index={index} />
              </View>
            )}
            ListEmptyComponent={
              <EmptyState
                icon="heart-outline"
                title="ยังไม่มีสินค้าในรายการโปรด"
                description="กดไอคอนหัวใจที่สินค้าที่คุณถูกใจเพื่อเก็บไว้ในรายการนี้"
                actionLabel="ไปเลือกดูสินค้า"
                onAction={() => router.replace('/(tabs)/catalog')}
              />
            }
          />
        )}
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
  content: {
    padding: Spacing.three,
    gap: Spacing.four,
  },
  columnWrap: {
    gap: Spacing.twoHalf,
  },
});
