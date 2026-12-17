import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Category, ProductFilterParams, ProductSortOption } from '@/types/commerce';

interface FilterSheetModalProps {
  visible: boolean;
  onClose: () => void;
  categories: Category[];
  availableSizes: string[];
  availableColors: { name: string; hex: string }[];
  currentFilters: ProductFilterParams;
  onApply: (filters: ProductFilterParams) => void;
}

const SORT_OPTIONS: { value: ProductSortOption; label: string }[] = [
  { value: 'featured', label: 'แนะนำสำหรับคุณ' },
  { value: 'newest', label: 'มาใหม่ล่าสุด' },
  { value: 'best_selling', label: 'ขายดีที่สุด' },
  { value: 'price_asc', label: 'ราคา: ต่ำ → สูง' },
  { value: 'price_desc', label: 'ราคา: สูง → ต่ำ' },
];

export function FilterSheetModal(props: FilterSheetModalProps) {
  return (
    <Modal
      visible={props.visible}
      animationType="slide"
      transparent
      onRequestClose={props.onClose}>
      {props.visible ? <FilterSheetContent {...props} /> : null}
    </Modal>
  );
}

function FilterSheetContent({
  onClose,
  categories,
  availableSizes,
  availableColors,
  currentFilters,
  onApply,
}: FilterSheetModalProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const [categorySlug, setCategorySlug] = useState<string | null>(
    currentFilters.categorySlug ?? null
  );
  const [minPrice, setMinPrice] = useState(
    currentFilters.minPrice != null ? String(currentFilters.minPrice) : ''
  );
  const [maxPrice, setMaxPrice] = useState(
    currentFilters.maxPrice != null ? String(currentFilters.maxPrice) : ''
  );
  const [size, setSize] = useState<string | null>(currentFilters.size ?? null);
  const [colorName, setColorName] = useState<string | null>(currentFilters.colorName ?? null);
  const [inStockOnly, setInStockOnly] = useState(Boolean(currentFilters.inStockOnly));
  const [sort, setSort] = useState<ProductSortOption>(currentFilters.sort ?? 'featured');

  const handleReset = () => {
    setCategorySlug(null);
    setMinPrice('');
    setMaxPrice('');
    setSize(null);
    setColorName(null);
    setInStockOnly(false);
    setSort('featured');
  };

  const handleApply = () => {
    const rawMin = minPrice.replace(/[^0-9]/g, '');
    const rawMax = maxPrice.replace(/[^0-9]/g, '');
    let parsedMin = rawMin ? Number(rawMin) : null;
    let parsedMax = rawMax ? Number(rawMax) : null;
    if (parsedMin != null && !Number.isFinite(parsedMin)) parsedMin = null;
    if (parsedMax != null && !Number.isFinite(parsedMax)) parsedMax = null;
    if (parsedMin != null && parsedMax != null && parsedMin > parsedMax) {
      [parsedMin, parsedMax] = [parsedMax, parsedMin];
    }
    onApply({
      ...currentFilters,
      categorySlug,
      minPrice: parsedMin,
      maxPrice: parsedMax,
      size,
      colorName,
      inStockOnly,
      sort,
    });
    onClose();
  };

  const sheetInner = (
    <View
      accessibilityViewIsModal
      style={[styles.sheet, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[Typography.subtitle, { color: colors.text }]}>
          ตัวกรองและการเรียงลำดับ
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ปิดหน้าต่างตัวกรอง"
          onPress={onClose}
          hitSlop={10}
          style={[styles.closeBtn, WebPointerStyle]}>
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <View style={styles.group}>
          <Text style={[Typography.captionBold, { color: colors.text }]}>เรียงลำดับ</Text>
          <View style={styles.chipWrap}>
            {SORT_OPTIONS.map((opt) => {
              const active = sort === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="button"
                  accessibilityLabel={`เรียงลำดับ ${opt.label}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => setSort(opt.value)}
                  style={[
                    styles.chip,
                    WebPointerStyle,
                    {
                      backgroundColor: active ? colors.accent : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.captionBold,
                      { color: active ? colors.accentText : colors.text },
                    ]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={[Typography.captionBold, { color: colors.text }]}>หมวดหมู่</Text>
          <View style={styles.chipWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="หมวดหมู่ ทั้งหมด"
              accessibilityState={{ selected: !categorySlug }}
              onPress={() => setCategorySlug(null)}
              style={[
                styles.chip,
                WebPointerStyle,
                {
                  backgroundColor: !categorySlug ? colors.accent : colors.surface,
                  borderColor: !categorySlug ? colors.accent : colors.border,
                },
              ]}>
              <Text
                style={[
                  Typography.captionBold,
                  { color: !categorySlug ? colors.accentText : colors.text },
                ]}>
                ทั้งหมด
              </Text>
            </Pressable>
            {categories.map((c) => {
              const active = categorySlug === c.slug;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  accessibilityLabel={`หมวดหมู่ ${c.name}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => setCategorySlug(active ? null : c.slug)}
                  style={[
                    styles.chip,
                    WebPointerStyle,
                    {
                      backgroundColor: active ? colors.accent : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.captionBold,
                      { color: active ? colors.accentText : colors.text },
                    ]}>
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={[Typography.captionBold, { color: colors.text }]}>
            ช่วงราคา (บาท)
          </Text>
          <View style={styles.priceInputs}>
            <Input
              containerStyle={styles.half}
              accessibilityLabel="ราคาต่ำสุด"
              placeholder="ต่ำสุด เช่น 500"
              keyboardType="numeric"
              value={minPrice}
              onChangeText={setMinPrice}
            />
            <Text style={[Typography.body, { color: colors.textMuted }]}>—</Text>
            <Input
              containerStyle={styles.half}
              accessibilityLabel="ราคาสูงสุด"
              placeholder="สูงสุด เช่น 3000"
              keyboardType="numeric"
              value={maxPrice}
              onChangeText={setMaxPrice}
            />
          </View>
        </View>

        {availableSizes.length > 0 ? (
          <View style={styles.group}>
            <Text style={[Typography.captionBold, { color: colors.text }]}>ไซส์</Text>
            <View style={styles.chipWrap}>
              {availableSizes.map((s) => {
                const active = size === s;
                return (
                  <Pressable
                    key={s}
                    accessibilityRole="button"
                    accessibilityLabel={`ไซส์ ${s}`}
                    accessibilityState={{ selected: active }}
                    onPress={() => setSize(active ? null : s)}
                    style={[
                      styles.chip,
                      WebPointerStyle,
                      {
                        backgroundColor: active ? colors.accent : colors.surface,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.captionBold,
                        { color: active ? colors.accentText : colors.text },
                      ]}>
                      {s}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {availableColors.length > 0 ? (
          <View style={styles.group}>
            <Text style={[Typography.captionBold, { color: colors.text }]}>สี</Text>
            <View style={styles.chipWrap}>
              {availableColors.map((c) => {
                const active = colorName === c.name;
                return (
                  <Pressable
                    key={c.name}
                    accessibilityRole="button"
                    accessibilityLabel={`สี ${c.name}`}
                    accessibilityState={{ selected: active }}
                    onPress={() => setColorName(active ? null : c.name)}
                    style={[
                      styles.chip,
                      styles.colorChip,
                      WebPointerStyle,
                      {
                        backgroundColor: active ? colors.accent : colors.surface,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}>
                    <View
                      style={[
                        styles.swatch,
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
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={[styles.switchRow, { borderTopColor: colors.border }]}>
          <View style={styles.half}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>
              เฉพาะสินค้าพร้อมส่ง
            </Text>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              ซ่อนรายการที่หมดสต็อกชั่วคราว
            </Text>
          </View>
          <Switch
            accessibilityLabel="เฉพาะสินค้าพร้อมส่ง"
            value={inStockOnly}
            onValueChange={setInStockOnly}
            trackColor={{ false: colors.borderStrong, true: colors.warmAccent }}
            thumbColor={Platform.OS === 'android' ? colors.surface : undefined}
          />
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom + Spacing.two, Spacing.three),
          },
        ]}>
        <Button
          label="ล้างตัวกรอง"
          variant="outline"
          onPress={handleReset}
          style={styles.resetBtn}
        />
        <Button label="ใช้ตัวกรอง" onPress={handleApply} style={styles.applyBtn} />
      </View>
    </View>
  );

  return (
    <View style={styles.backdrop}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="ปิดหน้าต่างตัวกรอง"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
      />
      {Platform.OS === 'web' ? (
        sheetInner
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardWrap}>
          {sheetInner}
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  keyboardWrap: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '88%',
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 640,
    maxHeight: Platform.OS === 'web' ? '86%' : '100%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderBottomWidth: 1,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: Spacing.four,
    gap: Spacing.four,
  },
  group: {
    gap: Spacing.twoHalf,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  colorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: Radius.pill,
    borderWidth: 0.8,
  },
  priceInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  half: {
    flex: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingTop: Spacing.three,
    borderTopWidth: 1,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.twoHalf,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: 1,
  },
  resetBtn: {
    flex: 1,
  },
  applyBtn: {
    flex: 2,
  },
});
