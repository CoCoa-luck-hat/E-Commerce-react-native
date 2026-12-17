import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FilterSheetModal } from '@/components/commerce/FilterSheetModal';
import { ProductCard } from '@/components/commerce/ProductCard';
import {
  FloatingBackToTop,
  ProductGridSkeleton,
  ScalePressable,
} from '@/components/motion/MotionPrimitives';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  getResponsiveColumns,
  MaxContentWidth,
  Radius,
  Spacing,
  Typography,
  WebPointerStyle,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useToastStore } from '@/stores/toast-store';
import type { Category, Product, ProductFilterParams, ProductSortOption } from '@/types/commerce';
import { formatTHB } from '@/utils/format';

export default function CatalogScreen() {
  const params = useLocalSearchParams<{
    category?: string;
    flashSale?: string;
    sort?: ProductSortOption;
  }>();
  const routeKey = `${params.category ?? ''}|${params.flashSale ?? ''}|${params.sort ?? ''}`;

  return (
    <CatalogContent
      key={routeKey}
      initialCategory={params.category ?? null}
      initialFlashSale={params.flashSale === '1'}
      initialSort={params.sort ?? 'featured'}
    />
  );
}

function CatalogContent({
  initialCategory,
  initialFlashSale,
  initialSort,
}: {
  initialCategory: string | null;
  initialFlashSale: boolean;
  initialSort: ProductSortOption;
}) {
  const colors = useTheme();
  const showToast = useToastStore((s) => s.show);
  const { width: windowWidth } = useWindowDimensions();
  const listRef = useRef<Animated.FlatList<Product>>(null);
  const scrollY = useSharedValue(0);
  const filterReqIdRef = useRef(0);

  const numColumns = getResponsiveColumns(windowWidth);
  const containerWidth = Math.min(windowWidth, MaxContentWidth);
  const cardWidth = Math.floor(
    (containerWidth - Spacing.three * 2 - Spacing.twoHalf * (numColumns - 1)) / numColumns
  );

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.set(event.contentOffset.y);
    },
  });

  const [categories, setCategories] = useState<Category[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const [searchText, setSearchText] = useState('');
  const [filters, setFilters] = useState<ProductFilterParams>({
    query: '',
    categorySlug: initialCategory,
    flashSaleOnly: initialFlashSale,
    sort: initialSort,
  });

  // Debounce search text into filters.query so typing never hammers the repo on every keystroke
  useEffect(() => {
    const id = setTimeout(() => {
      setFilters((prev) => (prev.query === searchText ? prev : { ...prev, query: searchText }));
    }, 180);
    return () => clearTimeout(id);
  }, [searchText]);

  const loadMetadata = useCallback(
    async (isRefresh = false, isActive?: () => boolean) => {
      if (isRefresh) setRefreshing(true);
      try {
        const [cats, all] = await Promise.all([
          repository.getCategories(),
          repository.getProducts(),
        ]);
        if (isActive && !isActive()) return;
        setCategories(cats);
        setAllProducts(all);
      } catch {
        if (!isActive || isActive()) {
          showToast('โหลดหมวดหมู่สินค้าไม่สำเร็จ', 'warning');
        }
      } finally {
        if (!isActive || isActive()) {
          setRefreshing(false);
        }
      }
    },
    [showToast]
  );

  const loadFiltered = useCallback(
    async (currentFilters: ProductFilterParams) => {
      const reqId = ++filterReqIdRef.current;
      try {
        const list = await repository.getProducts(currentFilters);
        if (reqId !== filterReqIdRef.current) return;
        setFilteredProducts(list);
      } catch {
        if (reqId === filterReqIdRef.current) {
          showToast('ค้นหาสินค้าไม่สำเร็จ กรุณาลองใหม่', 'warning');
        }
      } finally {
        if (reqId === filterReqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [showToast]
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadMetadata(false, () => active);
      return () => {
        active = false;
      };
    }, [loadMetadata])
  );

  useEffect(() => {
    void loadFiltered(filters);
  }, [filters, loadFiltered]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadMetadata(true), loadFiltered(filters)]);
    } finally {
      setRefreshing(false);
    }
  };

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    allProducts.forEach((p) =>
      p.variants.forEach((v) => {
        if (v.isActive) set.add(v.size);
      })
    );
    return Array.from(set);
  }, [allProducts]);

  const availableColors = useMemo(() => {
    const map = new Map<string, string>();
    allProducts.forEach((p) =>
      p.variants.forEach((v) => {
        if (v.isActive && !map.has(v.colorName)) {
          map.set(v.colorName, v.colorHex);
        }
      })
    );
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [allProducts]);

  const activeFilterCount = [
    filters.minPrice != null || filters.maxPrice != null,
    Boolean(filters.size),
    Boolean(filters.colorName),
    Boolean(filters.inStockOnly),
    Boolean(filters.flashSaleOnly),
    filters.sort && filters.sort !== 'featured',
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setSearchText('');
    setFilters({ query: '', sort: 'featured' });
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.container}>
        {/* Search & Filter Header */}
        <View style={styles.header}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.surface,
                borderColor: searchFocused ? colors.accent : colors.border,
                borderWidth: searchFocused ? 1.5 : 1,
              },
            ]}>
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <TextInput
              accessibilityLabel="ค้นหาชื่อสินค้าและหมวดหมู่"
              value={searchText}
              onChangeText={setSearchText}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder="ค้นหาชื่อสินค้า, หมวดหมู่..."
              placeholderTextColor={colors.textMuted}
              returnKeyType="search"
              style={[
                Typography.body,
                styles.searchInput,
                Platform.OS === 'web' && styles.webInput,
                { color: colors.text },
              ]}
            />
            {searchText ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="ล้างคำค้นหา"
                onPress={() => {
                  setSearchText('');
                  setFilters((prev) => ({ ...prev, query: '' }));
                }}
                hitSlop={10}
                style={WebPointerStyle}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel={
              activeFilterCount > 0
                ? `เปิดตัวกรองสินค้า กำลังใช้งาน ${activeFilterCount} ตัวกรอง`
                : 'เปิดตัวกรองสินค้าและการเรียงลำดับ'
            }
            onPress={() => setFilterModalOpen(true)}
            haptic
            hoverLift={-1.5}
            style={[
              styles.filterBtn,
              {
                backgroundColor: activeFilterCount > 0 ? colors.accent : colors.surface,
                borderColor: activeFilterCount > 0 ? colors.accent : colors.border,
              },
            ]}>
            <Ionicons
              name="options-outline"
              size={19}
              color={activeFilterCount > 0 ? colors.accentText : colors.text}
            />
            {activeFilterCount > 0 ? (
              <Text style={[Typography.micro, { color: colors.accentText }]}>
                {activeFilterCount}
              </Text>
            ) : null}
          </ScalePressable>
        </View>

        {/* Category Pills with Tactile Spring + Hover */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catRow}
          style={styles.catScroll}>
          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel="หมวดหมู่ทั้งหมด"
            accessibilityState={{ selected: !filters.categorySlug }}
            onPress={() => setFilters((prev) => ({ ...prev, categorySlug: null }))}
            haptic
            hoverLift={-1.5}
            style={[
              styles.catPill,
              {
                backgroundColor: !filters.categorySlug ? colors.accent : colors.surface,
                borderColor: !filters.categorySlug ? colors.accent : colors.border,
              },
            ]}>
            <Text
              style={[
                Typography.captionBold,
                { color: !filters.categorySlug ? colors.accentText : colors.text },
              ]}>
              ทั้งหมด
            </Text>
          </ScalePressable>
          {categories.map((cat) => {
            const selected = filters.categorySlug === cat.slug;
            return (
              <ScalePressable
                key={cat.id}
                accessibilityRole="button"
                accessibilityLabel={`หมวดหมู่ ${cat.name}`}
                accessibilityState={{ selected }}
                onPress={() =>
                  setFilters((prev) => ({
                    ...prev,
                    categorySlug: selected ? null : cat.slug,
                  }))
                }
                haptic
                hoverLift={-1.5}
                style={[
                  styles.catPill,
                  {
                    backgroundColor: selected ? colors.accent : colors.surface,
                    borderColor: selected ? colors.accent : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    Typography.captionBold,
                    { color: selected ? colors.accentText : colors.text },
                  ]}>
                  {cat.name}
                </Text>
              </ScalePressable>
            );
          })}
        </ScrollView>

        {/* Active filter summary tags */}
        {activeFilterCount > 0 || filters.flashSaleOnly ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.activeRow}
            style={styles.activeScroll}>
            {filters.flashSaleOnly ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="นำตัวกรอง Flash Sale ออก"
                onPress={() => setFilters((p) => ({ ...p, flashSaleOnly: false }))}
                hitSlop={6}
                style={[styles.activeTag, WebPointerStyle, { backgroundColor: colors.warmAccentSoft }]}>
                <Text style={[Typography.micro, { color: colors.warmAccent }]}>
                  FLASH SALE ×
                </Text>
              </Pressable>
            ) : null}
            {filters.minPrice != null || filters.maxPrice != null ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="นำตัวกรองช่วงราคาออก"
                onPress={() => setFilters((p) => ({ ...p, minPrice: null, maxPrice: null }))}
                hitSlop={6}
                style={[styles.activeTag, WebPointerStyle, { backgroundColor: colors.surfaceSubtle }]}>
                <Text style={[Typography.micro, { color: colors.text }]}>
                  ราคา {filters.minPrice != null ? formatTHB(filters.minPrice) : '฿0'}–
                  {filters.maxPrice != null ? formatTHB(filters.maxPrice) : '∞'} ×
                </Text>
              </Pressable>
            ) : null}
            {filters.size ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`นำตัวกรองไซส์ ${filters.size} ออก`}
                onPress={() => setFilters((p) => ({ ...p, size: null }))}
                hitSlop={6}
                style={[styles.activeTag, WebPointerStyle, { backgroundColor: colors.surfaceSubtle }]}>
                <Text style={[Typography.micro, { color: colors.text }]}>
                  ไซส์ {filters.size} ×
                </Text>
              </Pressable>
            ) : null}
            {filters.colorName ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`นำตัวกรองสี ${filters.colorName} ออก`}
                onPress={() => setFilters((p) => ({ ...p, colorName: null }))}
                hitSlop={6}
                style={[styles.activeTag, WebPointerStyle, { backgroundColor: colors.surfaceSubtle }]}>
                <Text style={[Typography.micro, { color: colors.text }]}>
                  สี {filters.colorName} ×
                </Text>
              </Pressable>
            ) : null}
            {filters.inStockOnly ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="นำตัวกรองเฉพาะสินค้าพร้อมส่งออก"
                onPress={() => setFilters((p) => ({ ...p, inStockOnly: false }))}
                hitSlop={6}
                style={[styles.activeTag, WebPointerStyle, { backgroundColor: colors.surfaceSubtle }]}>
                <Text style={[Typography.micro, { color: colors.text }]}>พร้อมส่งเท่านั้น ×</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ล้างตัวกรองทั้งหมด"
              onPress={clearAllFilters}
              hitSlop={8}
              style={[styles.clearLink, WebPointerStyle]}>
              <Text style={[Typography.micro, { color: colors.warmAccent }]}>ล้างทั้งหมด</Text>
            </Pressable>
          </ScrollView>
        ) : null}

        <View style={styles.resultMeta}>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            พบสินค้า {filteredProducts.length} รายการ
          </Text>
        </View>

        {loading ? (
          <View style={styles.skeletonWrap}>
            <ProductGridSkeleton count={6} />
          </View>
        ) : (
          <Animated.FlatList
            key={`catalog-grid-${numColumns}`}
            ref={listRef}
            data={filteredProducts}
            keyExtractor={(item) => item.id}
            numColumns={numColumns}
            onScroll={onScroll}
            scrollEventThrottle={16}
            columnWrapperStyle={styles.columnWrap}
            contentContainerStyle={styles.gridContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void handleRefresh()}
                tintColor={colors.text}
              />
            }
            renderItem={({ item, index }) => (
              <View style={{ width: cardWidth }}>
                <ProductCard product={item} width={cardWidth} index={index} />
              </View>
            )}
            ListEmptyComponent={
              <EmptyState
                icon="search-outline"
                title="ไม่พบสินค้าที่ตรงกับเงื่อนไข"
                description="ลองเปลี่ยนคำค้นหาหรือปรับตัวกรองราคา สี และไซส์ใหม่อีกครั้ง"
                actionLabel="ล้างตัวกรองทั้งหมด"
                onAction={clearAllFilters}
              />
            }
          />
        )}
      </View>

      <FloatingBackToTop
        scrollY={scrollY}
        onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
      />

      <FilterSheetModal
        visible={filterModalOpen}
        onClose={() => setFilterModalOpen(false)}
        categories={categories}
        availableSizes={availableSizes}
        availableColors={availableColors}
        currentFilters={filters}
        onApply={setFilters}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    alignItems: 'center',
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.twoHalf,
  },
  searchBox: {
    flex: 1,
    height: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
  },
  webInput: {
    outlineStyle: 'none' as never,
  },
  filterBtn: {
    height: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  catScroll: {
    flexGrow: 0,
  },
  catRow: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
    paddingBottom: Spacing.two,
  },
  catPill: {
    minHeight: 38,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  activeScroll: {
    flexGrow: 0,
  },
  activeRow: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
    paddingBottom: Spacing.two,
    alignItems: 'center',
  },
  activeTag: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  clearLink: {
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  resultMeta: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
  },
  skeletonWrap: {
    flex: 1,
    paddingHorizontal: Spacing.three,
  },
  gridContent: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.six,
    gap: Spacing.four,
  },
  columnWrap: {
    gap: Spacing.twoHalf,
  },
});
