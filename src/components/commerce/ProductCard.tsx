import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { WishlistHeartButton } from '@/components/motion/MotionPrimitives';
import {
  getStaggerDelay,
  SPRING_FLUID,
  SPRING_SNAPPY,
  TIMING_EDITORIAL,
} from '@/constants/motion';
import { Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import { useWishlistStore } from '@/stores/wishlist-store';
import type { Product } from '@/types/commerce';
import { calculateDiscountPercent, formatTHB } from '@/utils/format';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface ProductCardProps {
  product: Product;
  width?: number;
  index?: number;
}

export function ProductCard({ product, width, index = 0 }: ProductCardProps) {
  const colors = useTheme();
  const reduced = useReducedMotion();
  const user = useAuthStore((s) => s.user);
  const isSaved = useWishlistStore((s) => s.productIds.includes(product.id));
  const toggleWishlist = useWishlistStore((s) => s.toggle);
  const showToast = useToastStore((s) => s.show);

  const [imgError, setImgError] = useState(false);
  const togglingRef = useRef(false);

  const cardScale = useSharedValue(1);
  const cardLift = useSharedValue(0);
  const imageZoom = useSharedValue(1);

  const cardAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: cardLift.get() }, { scale: cardScale.get() }],
  }));

  const imageAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: imageZoom.get() }],
  }));

  const discountPct = calculateDiscountPercent(product.basePrice, product.compareAtPrice);
  const totalStock = product.variants
    .filter((v) => v.isActive)
    .reduce((sum, v) => sum + v.stock, 0);
  const isOutOfStock = totalStock <= 0;

  const uniqueColors = Array.from(
    new Map(
      product.variants
        .filter((v) => v.isActive)
        .map((v) => [v.colorName, v.colorHex])
    ).entries()
  ).slice(0, 4);

  const handleWishlistPress = async () => {
    if (togglingRef.current) return;
    if (!user) {
      showToast('กรุณาเข้าสู่ระบบเพื่อบันทึกรายการโปรด', 'warning');
      router.push('/auth/login');
      return;
    }
    togglingRef.current = true;
    try {
      const saved = await toggleWishlist(user.id, product.id);
      showToast(saved ? 'บันทึกในรายการโปรดแล้ว' : 'นำออกจากรายการโปรดแล้ว', 'default');
    } catch {
      showToast('ไม่สามารถอัปเดตรายการโปรดได้ กรุณาลองใหม่', 'danger');
    } finally {
      togglingRef.current = false;
    }
  };

  const entering = reduced
    ? undefined
    : FadeInDown.delay(getStaggerDelay(index))
        .duration(360)
        .springify()
        .damping(22)
        .stiffness(180);

  const a11yLabel = [
    product.name,
    formatTHB(product.basePrice),
    discountPct ? `ลด ${discountPct} เปอร์เซ็นต์` : null,
    isOutOfStock ? 'สินค้าหมด' : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Animated.View entering={entering} style={width ? { width } : styles.flexCard}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        onPress={() => router.push(`/product/${product.id}`)}
        onPressIn={() => {
          if (!reduced) {
            cardScale.set(withSpring(0.968, SPRING_SNAPPY));
          }
        }}
        onPressOut={() => {
          if (!reduced) {
            cardScale.set(withSpring(1, SPRING_FLUID));
          }
        }}
        onHoverIn={() => {
          if (!reduced) {
            cardLift.set(withSpring(-4, SPRING_FLUID));
            imageZoom.set(withTiming(1.055, TIMING_EDITORIAL));
          }
        }}
        onHoverOut={() => {
          if (!reduced) {
            cardLift.set(withSpring(0, SPRING_FLUID));
            imageZoom.set(withTiming(1, TIMING_EDITORIAL));
          }
        }}
        style={[styles.card, WebPointerStyle, cardAnimStyle]}>
        <View style={[styles.imageWrap, { backgroundColor: colors.imageCanvas }]}>
          <Animated.View style={[styles.imageFill, imageAnimStyle]}>
            {product.images[0] && !imgError ? (
              <Image
                source={{ uri: product.images[0] }}
                style={styles.image}
                contentFit="cover"
                transition={220}
                onError={() => setImgError(true)}
              />
            ) : (
              <View style={styles.imageFallback}>
                <Ionicons name="shirt-outline" size={32} color={colors.textMuted} />
              </View>
            )}
          </Animated.View>

          <View style={styles.topRow}>
            <View style={styles.badges}>
              {product.isFlashSale ? (
                <View style={[styles.tag, { backgroundColor: colors.warmAccent }]}>
                  <Text style={[Typography.micro, { color: colors.warmAccentText }]}>FLASH</Text>
                </View>
              ) : null}
              {discountPct ? (
                <View style={[styles.tag, { backgroundColor: colors.accent }]}>
                  <Text style={[Typography.micro, { color: colors.accentText }]}>
                    -{discountPct}%
                  </Text>
                </View>
              ) : null}
            </View>

            <WishlistHeartButton
              saved={isSaved}
              productName={product.name}
              onPress={() => void handleWishlistPress()}
            />
          </View>

          {isOutOfStock ? (
            <View style={[styles.soldOutOverlay, { backgroundColor: colors.overlay }]}>
              <Text style={[Typography.captionBold, { color: '#FFFFFF' }]}>สินค้าหมด</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.meta}>
          {uniqueColors.length > 0 ? (
            <View style={styles.swatchRow}>
              {uniqueColors.map(([name, hex]) => (
                <View
                  key={name}
                  style={[
                    styles.swatchDot,
                    { backgroundColor: hex, borderColor: colors.borderStrong },
                  ]}
                />
              ))}
            </View>
          ) : null}

          <Text style={[Typography.captionBold, { color: colors.text }]} numberOfLines={2}>
            {product.name}
          </Text>

          <View style={styles.priceRow}>
            <Text
              style={[
                Typography.bodyBold,
                styles.tabular,
                { color: discountPct ? colors.warmAccent : colors.text },
              ]}>
              {formatTHB(product.basePrice)}
            </Text>
            {product.compareAtPrice && product.compareAtPrice > product.basePrice ? (
              <Text
                style={[
                  Typography.caption,
                  styles.strike,
                  styles.tabular,
                  { color: colors.textMuted },
                ]}>
                {formatTHB(product.compareAtPrice)}
              </Text>
            ) : null}
          </View>

          {product.ratingCount > 0 ? (
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={11} color="#D99B26" />
              <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                {product.ratingAvg.toFixed(1)} ({product.ratingCount})
              </Text>
            </View>
          ) : null}
        </View>
      </AnimatedPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
  },
  flexCard: {
    flex: 1,
  },
  imageWrap: {
    aspectRatio: 3 / 4,
    borderRadius: Radius.md,
    overflow: 'hidden',
    position: 'relative',
  },
  imageFill: {
    width: '100%',
    height: '100%',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imageFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRow: {
    position: 'absolute',
    top: Spacing.two,
    left: Spacing.two,
    right: Spacing.two,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  badges: {
    gap: 4,
  },
  tag: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radius.xs,
    alignSelf: 'flex-start',
  },
  soldOutOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    gap: 4,
    paddingHorizontal: 2,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  swatchDot: {
    width: 11,
    height: 11,
    borderRadius: Radius.pill,
    borderWidth: 0.8,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  strike: {
    textDecorationLine: 'line-through',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
});
