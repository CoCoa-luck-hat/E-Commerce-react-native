import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Product } from '@/types/commerce';
import { formatCountdown } from '@/utils/format';

import { ProductCard } from './ProductCard';

interface FlashSaleStripProps {
  products: Product[];
}

function FlashSaleCountdown({ targetIso }: { targetIso: string }) {
  const colors = useTheme();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const cd = formatCountdown(targetIso, nowMs);

  return (
    <View
      accessible
      accessibilityLabel={`เหลือเวลา Flash Sale ${cd.hours} ชั่วโมง ${cd.minutes} นาที ${cd.seconds} วินาที`}
      style={styles.timerRow}>
      {[cd.hours, cd.minutes, cd.seconds].map((unit, idx) => (
        <View key={idx} style={styles.timerGroup}>
          <View style={[styles.timerBox, { backgroundColor: colors.accent }]}>
            <Text
              style={[
                Typography.micro,
                styles.tabular,
                { color: colors.accentText },
              ]}>
              {unit}
            </Text>
          </View>
          {idx < 2 ? (
            <Text style={[Typography.captionBold, { color: colors.text }]}>:</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function FlashSaleStrip({ products }: FlashSaleStripProps) {
  const colors = useTheme();
  const [fallbackEndIso] = useState(() =>
    new Date(Date.now() + 1000 * 60 * 60 * 12).toISOString()
  );

  if (!products.length) return null;

  const targetIso =
    products.find((p) => p.flashSaleEndsAt)?.flashSaleEndsAt ?? fallbackEndIso;

  return (
    <View style={[styles.section, { backgroundColor: colors.surfaceSubtle }]}>
      <View style={styles.header}>
        <View style={styles.titleGroup}>
          <View style={styles.flashTitleRow}>
            <Ionicons name="flash" size={16} color={colors.warmAccent} />
            <Text accessibilityRole="header" style={[Typography.subtitle, { color: colors.text }]}>
              FLASH SALE
            </Text>
          </View>
          <FlashSaleCountdown targetIso={targetIso} />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ดูสินค้า Flash Sale ทั้งหมด"
          onPress={() =>
            router.push({ pathname: '/(tabs)/catalog', params: { flashSale: '1' } })
          }
          style={[styles.viewAllBtn, WebPointerStyle]}
          hitSlop={10}>
          <Text style={[Typography.captionBold, { color: colors.warmAccent }]}>
            ดูทั้งหมด →
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={products}
        keyExtractor={(item) => item.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => <ProductCard product={item} width={162} index={index} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingVertical: Spacing.four,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  flashTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timerGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timerBox: {
    minWidth: 26,
    height: 24,
    paddingHorizontal: 5,
    borderRadius: Radius.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewAllBtn: {
    minHeight: 36,
    justifyContent: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  list: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.twoHalf,
  },
});
