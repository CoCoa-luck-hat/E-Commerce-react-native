import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BannerCarousel } from '@/components/commerce/BannerCarousel';
import { FlashSaleStrip } from '@/components/commerce/FlashSaleStrip';
import { ProductCard } from '@/components/commerce/ProductCard';
import {
  FloatingBackToTop,
  HomeSkeleton,
  RevealSection,
  ScalePressable,
} from '@/components/motion/MotionPrimitives';
import { SectionHeader } from '@/components/ui/SectionHeader';
import {
  getResponsiveColumns,
  MaxContentWidth,
  Radius,
  Spacing,
  Typography,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useNotificationStore } from '@/stores/notification-store';
import { useToastStore } from '@/stores/toast-store';
import type { Banner, Category, Product } from '@/types/commerce';
import { formatTHB } from '@/utils/format';

export default function HomeScreen() {
  const colors = useTheme();
  const reduced = useReducedMotion();
  const { width: windowWidth } = useWindowDimensions();
  const storeSettings = useAuthStore((s) => s.storeSettings);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const showToast = useToastStore((s) => s.show);

  const [banners, setBanners] = useState<Banner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const scrollRef = useRef<Animated.ScrollView>(null);
  const scrollY = useSharedValue(0);
  const gridColumns = getResponsiveColumns(windowWidth);
  const gridCellWidth = `${100 / gridColumns}%` as `${number}%`;

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.set(event.contentOffset.y);
    },
  });

  const stickyHeaderStyle = useAnimatedStyle(() => {
    const progress = interpolate(scrollY.get(), [0, 56], [0, 1], Extrapolation.CLAMP);
    return {
      paddingVertical: reduced ? 10 : interpolate(progress, [0, 1], [12, 8]),
      borderBottomWidth: progress > 0.08 ? StyleSheet.hairlineWidth : 0,
      borderBottomColor: colors.border,
      backgroundColor: progress > 0.3 ? colors.surface : colors.background,
    };
  }, [colors.background, colors.border, colors.surface, reduced]);

  const subtitleStyle = useAnimatedStyle(() => {
    if (reduced) return {};
    const opacity = interpolate(scrollY.get(), [0, 42], [1, 0], Extrapolation.CLAMP);
    const height = interpolate(scrollY.get(), [0, 42], [21, 0], Extrapolation.CLAMP);
    return {
      opacity,
      height,
      overflow: 'hidden',
    };
  }, [reduced]);

  const loadData = useCallback(
    async (isRefresh = false, isActive?: () => boolean) => {
      if (isRefresh) setRefreshing(true);
      try {
        const [b, c, p] = await Promise.all([
          repository.getBanners(),
          repository.getCategories(),
          repository.getProducts({ sort: 'featured' }),
        ]);
        if (isActive && !isActive()) return;
        setBanners(b);
        setCategories(c);
        setProducts(p);
      } catch {
        if (!isActive || isActive()) {
          showToast('โหลดข้อมูลหน้าแรกไม่สำเร็จ ลองดึงเพื่อรีเฟรชอีกครั้ง', 'warning');
        }
      } finally {
        if (!isActive || isActive()) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [showToast]
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadData(false, () => active);
      return () => {
        active = false;
      };
    }, [loadData])
  );

  const flashProducts = products.filter((p) => p.isFlashSale);
  const featuredProducts = products.filter((p) => p.isFeatured).slice(0, 6);
  const newestProducts = [...products]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Sticky Animated Editorial Header */}
      <Animated.View style={[styles.stickyBar, stickyHeaderStyle]}>
        <View style={styles.stickyInner}>
          <View style={styles.flex}>
            <Text style={[Typography.title, styles.brandTitle, { color: colors.text }]}>
              {storeSettings.storeName}
            </Text>
            <Animated.View style={subtitleStyle}>
              <Text style={[Typography.caption, { color: colors.textSecondary }]} numberOfLines={1}>
                ส่งฟรีเมื่อช้อปครบ {formatTHB(storeSettings.freeShippingThreshold)} • พร้อมเพย์ & เก็บเงินปลายทาง
              </Text>
            </Animated.View>
          </View>

          <View style={styles.headerActions}>
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel="รายการโปรด"
              onPress={() => router.push('/wishlist')}
              haptic
              hoverLift={-2}
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
              hitSlop={6}>
              <Ionicons name="heart-outline" size={20} color={colors.text} />
            </ScalePressable>
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel={
                unreadCount > 0 ? `การแจ้งเตือน ${unreadCount} รายการใหม่` : 'การแจ้งเตือน'
              }
              onPress={() => router.push('/notifications')}
              haptic
              hoverLift={-2}
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
              hitSlop={6}>
              <Ionicons name="notifications-outline" size={20} color={colors.text} />
              {unreadCount > 0 ? (
                <View style={[styles.notifDot, { backgroundColor: colors.warmAccent }]}>
                  <Text style={[styles.notifDotText, { color: colors.warmAccentText }]}>
                    {unreadCount > 9 ? '9+' : String(unreadCount)}
                  </Text>
                </View>
              ) : null}
            </ScalePressable>
          </View>
        </View>
      </Animated.View>

      <Animated.ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadData(true)}
            tintColor={colors.text}
          />
        }>
        <View style={styles.innerWrap}>
          {/* Animated Search Bar Shortcut */}
          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel="ค้นหาสินค้า"
            onPress={() => router.push('/(tabs)/catalog')}
            pressScale={0.985}
            hoverLift={-1}
            hoverScale={1.005}
            style={[
              styles.searchBar,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <Text style={[Typography.body, styles.flex, { color: colors.textMuted }]} numberOfLines={1}>
              ค้นหาเสื้อเชิ้ตลินิน, กระเป๋าโท้ท, สนีกเกอร์...
            </Text>
          </ScalePressable>

          {loading ? (
            <HomeSkeleton />
          ) : (
            <>
              {/* Hero Editorial Banners with Scroll Parallax & Depth */}
              <RevealSection index={0}>
                <BannerCarousel banners={banners} />
              </RevealSection>

              {/* Category Rail with Tactile Spring + Hover Lift */}
              <RevealSection index={1} style={styles.sectionBlock}>
                <View style={styles.padded}>
                  <SectionHeader
                    kicker="CATEGORIES"
                    title="เลือกช้อปตามหมวดหมู่"
                    actionLabel="ทั้งหมด"
                    onAction={() => router.push('/(tabs)/catalog')}
                  />
                </View>

                <FlatList
                  data={categories}
                  keyExtractor={(item) => item.id}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.catList}
                  renderItem={({ item }) => (
                    <ScalePressable
                      accessibilityRole="button"
                      accessibilityLabel={`หมวดหมู่ ${item.name}`}
                      onPress={() =>
                        router.push({
                          pathname: '/(tabs)/catalog',
                          params: { category: item.slug },
                        })
                      }
                      haptic
                      hoverLift={-4}
                      hoverScale={1.04}
                      style={styles.catItem}>
                      <View
                        style={[
                          styles.catImageWrap,
                          { backgroundColor: colors.imageCanvas, borderColor: colors.border },
                        ]}>
                        <Image
                          source={{ uri: item.imageUrl }}
                          style={styles.catImage}
                          contentFit="cover"
                        />
                      </View>
                      <Text
                        style={[Typography.captionBold, styles.catLabel, { color: colors.text }]}
                        numberOfLines={1}>
                        {item.name}
                      </Text>
                    </ScalePressable>
                  )}
                />
              </RevealSection>

              {/* Flash Sale Strip */}
              <RevealSection index={2}>
                <FlashSaleStrip products={flashProducts} />
              </RevealSection>

              {/* Featured Editorial Grid (Responsive 2 / 3 / 4 columns) */}
              <View style={[styles.sectionBlock, styles.padded]}>
                <SectionHeader
                  kicker="CURATED SELECTION"
                  title="สินค้าแนะนำประจำสัปดาห์"
                  actionLabel="ดูทั้งหมด"
                  onAction={() => router.push('/(tabs)/catalog')}
                />
                <View style={styles.grid}>
                  {featuredProducts.map((product, idx) => (
                    <View key={product.id} style={[styles.gridCell, { width: gridCellWidth }]}>
                      <ProductCard product={product} index={idx} />
                    </View>
                  ))}
                </View>
              </View>

              {/* New Arrivals Grid */}
              <View style={[styles.sectionBlock, styles.padded]}>
                <SectionHeader
                  kicker="NEW ARRIVALS"
                  title="สินค้าเข้าใหม่ล่าสุด"
                  actionLabel="เรียงตามใหม่สุด"
                  onAction={() =>
                    router.push({ pathname: '/(tabs)/catalog', params: { sort: 'newest' } })
                  }
                />
                <View style={styles.grid}>
                  {newestProducts.map((product, idx) => (
                    <View key={product.id} style={[styles.gridCell, { width: gridCellWidth }]}>
                      <ProductCard product={product} index={idx} />
                    </View>
                  ))}
                </View>
              </View>
            </>
          )}
        </View>
      </Animated.ScrollView>

      <FloatingBackToTop
        scrollY={scrollY}
        onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  stickyBar: {
    width: '100%',
    alignItems: 'center',
    zIndex: 20,
  },
  stickyInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  scrollContent: {
    paddingTop: Spacing.two,
    paddingBottom: Spacing.six,
    alignItems: 'center',
  },
  innerWrap: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.four,
  },
  brandTitle: {
    letterSpacing: 1.8,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 3,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifDotText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  searchBar: {
    marginHorizontal: Spacing.three,
    height: 46,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  sectionBlock: {
    gap: Spacing.three,
  },
  padded: {
    paddingHorizontal: Spacing.three,
  },
  catList: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
  },
  catItem: {
    alignItems: 'center',
    width: 78,
    gap: 6,
  },
  catImageWrap: {
    width: 68,
    height: 68,
    borderRadius: Radius.pill,
    borderWidth: 1,
    overflow: 'hidden',
  },
  catImage: {
    width: '100%',
    height: '100%',
  },
  catLabel: {
    textAlign: 'center',
    fontSize: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -Spacing.one - 2,
    rowGap: Spacing.four,
  },
  gridCell: {
    width: '50%',
    paddingHorizontal: Spacing.one + 2,
  },
  flex: {
    flex: 1,
  },
});
