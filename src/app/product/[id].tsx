import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SizeGuideModal } from '@/components/commerce/SizeGuideModal';
import {
  RevealSection,
  ScalePressable,
  WishlistHeartButton,
} from '@/components/motion/MotionPrimitives';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { useToastStore } from '@/stores/toast-store';
import { useWishlistStore } from '@/stores/wishlist-store';
import type { Product, Review } from '@/types/commerce';
import { calculateDiscountPercent, formatThaiDate, formatTHB } from '@/utils/format';

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const user = useAuthStore((s) => s.user);
  const addItem = useCartStore((s) => s.addItem);
  const isSaved = useWishlistStore((s) => (id ? s.productIds.includes(id) : false));
  const toggleWishlist = useWishlistStore((s) => s.toggle);
  const showToast = useToastStore((s) => s.show);

  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const galleryListRef = useRef<FlatList<string>>(null);
  const togglingWishlistRef = useRef(false);

  const galleryWidth = Math.max(280, Math.min(windowWidth, MaxContentWidth));
  const galleryHeight = Math.min(galleryWidth * 1.15, 480);

  const scrollY = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.set(event.contentOffset.y);
    },
  });

  // Parallax downward depth + stretch-on-overscroll zoom!
  const galleryParallaxStyle = useAnimatedStyle(() => {
    if (reduced) return {};
    const y = scrollY.get();
    const translateY = interpolate(
      y,
      [-galleryHeight, 0, galleryHeight],
      [-galleryHeight * 0.5, 0, galleryHeight * 0.36],
      Extrapolation.CLAMP
    );
    const scale = interpolate(
      y,
      [-galleryHeight, 0, galleryHeight],
      [1.45, 1, 1],
      Extrapolation.CLAMP
    );
    return {
      transform: [{ translateY }, { scale }],
    };
  }, [galleryHeight, reduced]);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) {
        if (active) setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [p, r] = await Promise.all([
          repository.getProductById(id),
          repository.getProductReviews(id),
        ]);
        if (!active) return;
        setProduct(p);
        setReviews(r);
        if (p) {
          const firstActive =
            p.variants.find((v) => v.isActive && v.stock > 0) ??
            p.variants.find((v) => v.isActive);
          if (firstActive) {
            setSelectedColor(firstActive.colorName);
            setSelectedSize(firstActive.size);
          }
        }
      } catch {
        if (active) showToast('ไม่สามารถโหลดข้อมูลสินค้าได้', 'danger');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [id, showToast]);

  const activeVariants = useMemo(
    () => (product ? product.variants.filter((v) => v.isActive) : []),
    [product]
  );

  const colorOptions = useMemo(() => {
    const map = new Map<string, string>();
    activeVariants.forEach((v) => {
      if (!map.has(v.colorName)) map.set(v.colorName, v.colorHex);
    });
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [activeVariants]);

  const sizeOptionsForColor = useMemo(() => {
    const filtered = activeVariants.filter((v) => v.colorName === selectedColor);
    const list = filtered.length ? filtered : activeVariants;
    const seen = new Set<string>();
    return list.filter((v) => {
      if (seen.has(v.size)) return false;
      seen.add(v.size);
      return true;
    });
  }, [activeVariants, selectedColor]);

  const selectedVariant = useMemo(() => {
    return (
      activeVariants.find(
        (v) => v.colorName === selectedColor && v.size === selectedSize
      ) ??
      sizeOptionsForColor[0] ??
      null
    );
  }, [activeVariants, selectedColor, selectedSize, sizeOptionsForColor]);

  const handleSelectColor = (colorName: string) => {
    setSelectedColor(colorName);
    const variantsForColor = activeVariants.filter((v) => v.colorName === colorName);
    if (!variantsForColor.some((v) => v.size === selectedSize)) {
      const next = variantsForColor.find((v) => v.stock > 0) ?? variantsForColor[0];
      if (next) setSelectedSize(next.size);
    }
  };

  const handleToggleWishlist = async () => {
    if (!product || togglingWishlistRef.current) return;
    if (!user) {
      showToast('กรุณาเข้าสู่ระบบเพื่อบันทึกรายการโปรด', 'warning');
      router.push('/auth/login');
      return;
    }
    togglingWishlistRef.current = true;
    try {
      const saved = await toggleWishlist(user.id, product.id);
      showToast(saved ? 'บันทึกในรายการโปรดแล้ว' : 'นำออกจากรายการโปรดแล้ว', 'default');
    } catch {
      showToast('ไม่สามารถอัปเดตรายการโปรดได้', 'danger');
    } finally {
      togglingWishlistRef.current = false;
    }
  };

  const handleAddToCart = (buyNow = false) => {
    if (!product || !selectedVariant) return;
    const result = addItem(product, selectedVariant, 1);
    if (!result.ok) {
      showToast(result.reason ?? 'ไม่สามารถเพิ่มสินค้าได้', 'warning');
      return;
    }
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    if (buyNow) {
      if (!user) {
        router.push({ pathname: '/auth/login', params: { next: '/checkout' } });
      } else {
        router.push('/checkout');
      }
      return;
    }
    setJustAdded(true);
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    addedTimerRef.current = setTimeout(() => setJustAdded(false), 1400);
    showToast('เพิ่มลงตะกร้าเรียบร้อยแล้ว', 'success');
  };

  const scrollGalleryTo = (nextIdx: number) => {
    if (!product || product.images.length <= 1) return;
    const bounded = Math.max(0, Math.min(product.images.length - 1, nextIdx));
    setGalleryIndex(bounded);
    galleryListRef.current?.scrollToOffset({
      offset: bounded * galleryWidth,
      animated: true,
    });
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.text} />
      </View>
    );
  }

  if (!product) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="shirt-outline"
          title="ไม่พบสินค้านี้"
          actionLabel="กลับหน้าแรก"
          onAction={() => router.replace('/(tabs)')}
        />
      </View>
    );
  }

  const displayPrice = selectedVariant?.price ?? product.basePrice;
  const discountPct = calculateDiscountPercent(displayPrice, product.compareAtPrice);
  const inStock = (selectedVariant?.stock ?? 0) > 0;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: product.categoryName ?? 'รายละเอียดสินค้า',
          headerRight: () => (
            <WishlistHeartButton
              saved={isSaved}
              productName={product.name}
              onPress={() => void handleToggleWishlist()}
              size={20}
              style={styles.headerHeart}
            />
          ),
        }}
      />

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.innerWrap}>
          {/* Swipeable Editorial Gallery with Parallax + Stretch-on-Overscroll */}
          <View
            style={[
              styles.galleryWrap,
              { height: galleryHeight, backgroundColor: colors.imageCanvas },
            ]}>
            <Animated.View style={[styles.galleryParallaxInner, galleryParallaxStyle]}>
              {product.images.length > 0 ? (
                <FlatList
                  ref={galleryListRef}
                  data={product.images}
                  keyExtractor={(uri, idx) => `${uri}-${idx}`}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                    const idx = Math.round(e.nativeEvent.contentOffset.x / galleryWidth);
                    setGalleryIndex(Math.max(0, Math.min(product.images.length - 1, idx)));
                  }}
                  scrollEventThrottle={32}
                  renderItem={({ item }) => (
                    <Image
                      source={{ uri: item }}
                      style={{ width: galleryWidth, height: galleryHeight }}
                      contentFit="cover"
                      transition={200}
                    />
                  )}
                />
              ) : (
                <View style={styles.emptyImageFallback}>
                  <Ionicons name="shirt-outline" size={48} color={colors.textMuted} />
                </View>
              )}
            </Animated.View>

            {product.images.length > 1 ? (
              <>
                {galleryIndex > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="รูปสินค้าก่อนหน้า"
                    onPress={() => scrollGalleryTo(galleryIndex - 1)}
                    hitSlop={8}
                    style={[styles.galleryArrow, styles.galleryArrowLeft, WebPointerStyle]}>
                    <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
                  </Pressable>
                ) : null}
                {galleryIndex < product.images.length - 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="รูปสินค้าถัดไป"
                    onPress={() => scrollGalleryTo(galleryIndex + 1)}
                    hitSlop={8}
                    style={[styles.galleryArrow, styles.galleryArrowRight, WebPointerStyle]}>
                    <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
                  </Pressable>
                ) : null}
                <View style={styles.galleryCounter}>
                  <Text style={[Typography.micro, { color: '#FFFFFF' }]}>
                    {galleryIndex + 1} / {product.images.length}
                  </Text>
                </View>
              </>
            ) : null}
          </View>

          <View style={[styles.content, { backgroundColor: colors.background }]}>
            <RevealSection index={0} style={styles.blockGap}>
              {/* Badges & Rating */}
              <View style={styles.metaTopRow}>
                <View style={styles.badgeRow}>
                  {product.categoryName ? <Badge label={product.categoryName} /> : null}
                  {product.isFlashSale ? <Badge label="FLASH SALE" tone="warm" /> : null}
                  {discountPct ? <Badge label={`ประหยัด ${discountPct}%`} tone="accent" /> : null}
                </View>
                <View style={styles.ratingBadge}>
                  <Ionicons name="star" size={14} color="#D99B26" />
                  <Text style={[Typography.captionBold, { color: colors.text }]}>
                    {product.ratingCount > 0 ? product.ratingAvg.toFixed(1) : 'ใหม่'}
                  </Text>
                  {product.ratingCount > 0 ? (
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      ({product.ratingCount})
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Name & Price */}
              <Text style={[Typography.title, { color: colors.text }]}>{product.name}</Text>

              <View style={styles.priceRow}>
                <Text
                  style={[
                    Typography.display,
                    styles.tabular,
                    { color: discountPct ? colors.warmAccent : colors.text },
                  ]}>
                  {formatTHB(displayPrice)}
                </Text>
                {product.compareAtPrice && product.compareAtPrice > displayPrice ? (
                  <Text
                    style={[
                      Typography.subtitle,
                      styles.strike,
                      styles.tabular,
                      { color: colors.textMuted },
                    ]}>
                    {formatTHB(product.compareAtPrice)}
                  </Text>
                ) : null}
              </View>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>
                ราคารวม VAT 7% แล้ว • ขายแล้ว {product.soldCount} ชิ้น
              </Text>
            </RevealSection>

            {/* Color Swatches */}
            <RevealSection index={1} style={styles.variantSection}>
              <Text style={[Typography.captionBold, { color: colors.text }]}>
                สี: <Text style={{ color: colors.textSecondary }}>{selectedColor}</Text>
              </Text>
              <View style={styles.chipWrap}>
                {colorOptions.map((c) => {
                  const active = c.name === selectedColor;
                  return (
                    <ScalePressable
                      key={c.name}
                      accessibilityRole="button"
                      accessibilityLabel={`เลือกสี ${c.name}`}
                      accessibilityState={{ selected: active }}
                      onPress={() => handleSelectColor(c.name)}
                      haptic
                      hoverLift={-1.5}
                      style={[
                        styles.colorPill,
                        {
                          backgroundColor: active ? colors.accent : colors.surface,
                          borderColor: active ? colors.accent : colors.border,
                        },
                      ]}>
                      <View
                        style={[
                          styles.swatchDot,
                          { backgroundColor: c.hex, borderColor: colors.borderStrong },
                        ]}
                      />
                      <Text
                        style={[
                          Typography.captionBold,
                          { color: active ? colors.accentText : colors.text },
                        ]}>
                        {c.name}
                      </Text>
                    </ScalePressable>
                  );
                })}
              </View>
            </RevealSection>

            {/* Size Chips + Size Guide Modal Trigger */}
            <RevealSection index={2} style={styles.variantSection}>
              <View style={styles.sizeHeader}>
                <Text style={[Typography.captionBold, { color: colors.text }]}>
                  ไซส์: <Text style={{ color: colors.textSecondary }}>{selectedSize}</Text>
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="เปิดตารางไซส์"
                  onPress={() => setSizeGuideOpen(true)}
                  style={[styles.sizeGuideBtn, WebPointerStyle]}
                  hitSlop={10}>
                  <Ionicons name="resize-outline" size={15} color={colors.warmAccent} />
                  <Text style={[Typography.captionBold, { color: colors.warmAccent }]}>
                    ตารางไซส์
                  </Text>
                </Pressable>
              </View>

              <View style={styles.chipWrap}>
                {sizeOptionsForColor.map((variant) => {
                  const active = variant.size === selectedSize;
                  const out = variant.stock <= 0;
                  return (
                    <ScalePressable
                      key={variant.id}
                      accessibilityRole="button"
                      accessibilityLabel={`เลือกไซส์ ${variant.size}${out ? ' สินค้าหมด' : ''}`}
                      accessibilityState={{ selected: active, disabled: out }}
                      onPress={() => setSelectedSize(variant.size)}
                      haptic
                      hoverLift={-1.5}
                      style={[
                        styles.sizeChip,
                        {
                          backgroundColor: active ? colors.accent : colors.surface,
                          borderColor: active ? colors.accent : colors.border,
                          opacity: out ? 0.45 : 1,
                        },
                      ]}>
                      <Text
                        style={[
                          Typography.captionBold,
                          {
                            color: active ? colors.accentText : colors.text,
                            textDecorationLine: out ? 'line-through' : 'none',
                          },
                        ]}>
                        {variant.size}
                      </Text>
                    </ScalePressable>
                  );
                })}
              </View>

              {/* Live Per-Variant Stock Indicator */}
              {selectedVariant ? (
                <View style={styles.stockRow}>
                  <View
                    style={[
                      styles.stockDot,
                      {
                        backgroundColor:
                          selectedVariant.stock <= 0
                            ? colors.danger
                            : selectedVariant.stock <= 5
                              ? colors.warning
                              : colors.success,
                      },
                    ]}
                  />
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    {selectedVariant.stock <= 0
                      ? 'สินค้าหมดชั่วคราว'
                      : selectedVariant.stock <= 5
                        ? `เหลือเพียง ${selectedVariant.stock} ชิ้นสุดท้าย (SKU: ${selectedVariant.sku})`
                        : `พร้อมส่ง • คงเหลือ ${selectedVariant.stock} ชิ้น (SKU: ${selectedVariant.sku})`}
                  </Text>
                </View>
              ) : null}
            </RevealSection>

            {/* Description & Care */}
            <RevealSection
              index={3}
              style={[
                styles.infoCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[Typography.bodyBold, { color: colors.text }]}>รายละเอียดสินค้า</Text>
              <Text style={[Typography.body, { color: colors.textSecondary }]}>
                {product.description}
              </Text>
              {product.careInstructions ? (
                <>
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  <Text style={[Typography.captionBold, { color: colors.text }]}>
                    คำแนะนำการดูแลรักษา
                  </Text>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    {product.careInstructions}
                  </Text>
                </>
              ) : null}
            </RevealSection>

            {/* Verified Reviews */}
            <RevealSection
              index={4}
              style={[
                styles.infoCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.reviewHeader}>
                <Text style={[Typography.bodyBold, { color: colors.text }]}>
                  รีวิวจากผู้ซื้อจริง ({reviews.length})
                </Text>
                {product.ratingCount > 0 ? (
                  <View style={styles.ratingBadge}>
                    <Ionicons name="star" size={14} color="#D99B26" />
                    <Text style={[Typography.captionBold, { color: colors.text }]}>
                      {product.ratingAvg.toFixed(1)} / 5.0
                    </Text>
                  </View>
                ) : null}
              </View>

              {reviews.length === 0 ? (
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  ยังไม่มีรีวิวสำหรับสินค้านี้ ลูกค้าที่ได้รับสินค้าแล้วสามารถเขียนรีวิวได้จากหน้าคำสั่งซื้อ
                </Text>
              ) : (
                reviews.map((rev, idx) => (
                  <View
                    key={rev.id}
                    style={[
                      styles.reviewItem,
                      idx > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.border,
                        paddingTop: Spacing.twoHalf,
                      },
                    ]}>
                    <View style={styles.reviewMeta}>
                      <Text style={[Typography.captionBold, { color: colors.text }]}>
                        {rev.userName}
                      </Text>
                      <Text style={[Typography.micro, { color: colors.textMuted }]}>
                        {formatThaiDate(rev.createdAt, false)}
                      </Text>
                    </View>
                    <View style={styles.starsRow}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Ionicons
                          key={star}
                          name={star <= rev.rating ? 'star' : 'star-outline'}
                          size={13}
                          color="#D99B26"
                        />
                      ))}
                    </View>
                    {rev.comment ? (
                      <Text style={[Typography.body, { color: colors.textSecondary }]}>
                        {rev.comment}
                      </Text>
                    ) : null}
                  </View>
                ))
              )}
            </RevealSection>
          </View>
        </View>
      </Animated.ScrollView>

      {/* Sticky Bottom Buy Bar with Add-to-Cart Confirm Micro-Interaction */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom + Spacing.two, Spacing.four),
          },
        ]}>
        <View style={styles.bottomBarInner}>
          <Button
            label={
              !inStock
                ? 'สินค้าหมด'
                : justAdded
                  ? 'เพิ่มลงตะกร้าแล้ว ✓'
                  : 'เพิ่มลงตะกร้า'
            }
            variant={justAdded ? 'secondary' : 'outline'}
            disabled={!inStock}
            onPress={() => handleAddToCart(false)}
            style={styles.flex}
          />
          <Button
            label={inStock ? 'ซื้อเลย' : 'สินค้าหมด'}
            disabled={!inStock}
            onPress={() => handleAddToCart(true)}
            style={styles.flex}
          />
        </View>
      </View>

      <SizeGuideModal
        visible={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
        category={product.sizeGuideType}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerHeart: {
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  scrollContent: {
    alignItems: 'center',
    paddingBottom: Spacing.five,
  },
  innerWrap: {
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  galleryWrap: {
    position: 'relative',
    overflow: 'hidden',
  },
  galleryParallaxInner: {
    width: '100%',
    height: '100%',
  },
  emptyImageFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryArrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(20, 20, 19, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  galleryArrowLeft: {
    left: Spacing.three,
  },
  galleryArrowRight: {
    right: Spacing.three,
  },
  galleryCounter: {
    position: 'absolute',
    bottom: Spacing.three,
    right: Spacing.three,
    backgroundColor: 'rgba(20,20,19,0.72)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
  },
  blockGap: {
    gap: 6,
  },
  metaTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  strike: {
    textDecorationLine: 'line-through',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  variantSection: {
    gap: Spacing.two,
  },
  sizeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sizeGuideBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    gap: 4,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  colorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  swatchDot: {
    width: 14,
    height: 14,
    borderRadius: Radius.pill,
    borderWidth: 0.8,
  },
  sizeChip: {
    minWidth: 52,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 2,
  },
  stockDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.pill,
  },
  infoCard: {
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.two,
  },
  divider: {
    height: 1,
    marginVertical: Spacing.one,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewItem: {
    gap: 4,
  },
  reviewMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  bottomBar: {
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.twoHalf,
    borderTopWidth: 1,
  },
  bottomBarInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    gap: Spacing.twoHalf,
  },
  flex: {
    flex: 1,
  },
});
