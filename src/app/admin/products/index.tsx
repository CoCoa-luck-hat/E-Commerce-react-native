import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { MaxContentWidth, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import type { Product } from '@/types/commerce';
import { formatTHB } from '@/utils/format';

export default function AdminProductsListScreen() {
  const colors = useTheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const list = await repository.getProducts({
          query,
          includeInactive: true,
          sort: 'newest',
        });
        setProducts(list);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [query]
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/admin/products/new')}
              style={[styles.addBtn, { backgroundColor: colors.accent }]}
              hitSlop={6}>
              <Ionicons name="add" size={16} color={colors.accentText} />
              <Text style={[Typography.micro, { color: colors.accentText }]}>เพิ่มสินค้า</Text>
            </Pressable>
          ),
        }}
      />

      <View style={styles.innerWrap}>
        <View style={styles.searchWrap}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="ค้นหาชื่อสินค้าในร้าน..."
              placeholderTextColor={colors.textMuted}
              style={[Typography.body, styles.flex, { color: colors.text }]}
            />
          </View>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.text} />
          </View>
        ) : (
          <FlatList
            data={products}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => load(true)}
                tintColor={colors.text}
              />
            }
            renderItem={({ item }) => {
              const totalStock = item.variants.reduce((acc, v) => acc + v.stock, 0);
              return (
                <Pressable
                  onPress={() => router.push(`/admin/products/${item.id}`)}
                  style={[
                    styles.card,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}>
                  <Image
                    source={{ uri: item.images[0] }}
                    style={[styles.thumb, { backgroundColor: colors.imageCanvas }]}
                    contentFit="cover"
                  />
                  <View style={styles.flex}>
                    <View style={styles.topRow}>
                      <Text style={[Typography.bodyBold, styles.flex, { color: colors.text }]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Badge
                        label={item.isActive ? 'เปิดขาย' : 'ซ่อนอยู่'}
                        tone={item.isActive ? 'success' : 'neutral'}
                      />
                    </View>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      {item.categoryName} • {item.variants.length} ตัวเลือก
                    </Text>
                    <View style={styles.bottomRow}>
                      <Text style={[Typography.bodyBold, styles.tabular, { color: colors.text }]}>
                        {formatTHB(item.basePrice)}
                      </Text>
                      <Text
                        style={[
                          Typography.captionBold,
                          { color: totalStock <= 5 ? colors.warning : colors.textSecondary },
                        ]}>
                        สต็อกรวม {totalStock} ชิ้น
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <EmptyState
                icon="shirt-outline"
                title="ยังไม่มีสินค้า"
                actionLabel="เพิ่มสินค้าชิ้นแรก"
                onAction={() => router.push('/admin/products/new')}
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  searchWrap: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    height: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
  },
  listContent: {
    padding: Spacing.three,
    gap: Spacing.twoHalf,
    paddingBottom: Spacing.five,
  },
  card: {
    flexDirection: 'row',
    gap: Spacing.twoHalf,
    padding: Spacing.twoHalf,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  thumb: {
    width: 68,
    height: 86,
    borderRadius: Radius.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  flex: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
