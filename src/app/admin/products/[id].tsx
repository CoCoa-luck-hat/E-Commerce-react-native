import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MaxContentWidth, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useToastStore } from '@/stores/toast-store';
import type { Category, SizeGuideCategory } from '@/types/commerce';
import { slugify } from '@/utils/format';

interface EditableVariant {
  id?: string;
  sku: string;
  colorName: string;
  colorHex: string;
  size: string;
  price: string;
  stock: string;
  isActive: boolean;
}

const SIZE_GUIDE_TYPES: { key: SizeGuideCategory; label: string }[] = [
  { key: 'tops', label: 'เสื้อ/คลุม' },
  { key: 'bottoms', label: 'กางเกง' },
  { key: 'shoes', label: 'รองเท้า' },
  { key: 'bags', label: 'กระเป๋า' },
  { key: 'accessories', label: 'แอ็กเซสซอรี' },
];

export default function AdminProductEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const colors = useTheme();
  const showToast = useToastStore((s) => s.show);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sizeGuideType, setSizeGuideType] = useState<SizeGuideCategory>('tops');
  const [description, setDescription] = useState('');
  const [careInstructions, setCareInstructions] = useState('');
  const [basePrice, setBasePrice] = useState('1290');
  const [compareAtPrice, setCompareAtPrice] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isFlashSale, setIsFlashSale] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [variants, setVariants] = useState<EditableVariant[]>([
    {
      sku: 'VL-NEW-IV-M',
      colorName: 'ขาวครีม Ivory',
      colorHex: '#F3EFE6',
      size: 'M',
      price: '1290',
      stock: '10',
      isActive: true,
    },
  ]);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const cats = await repository.getCategories();
        if (!mounted) return;
        setCategories(cats);
        if (!isNew && id) {
          const prod = await repository.getProductById(id);
          if (prod && mounted) {
            setName(prod.name);
            setCategoryId(prod.categoryId);
            setSizeGuideType(prod.sizeGuideType);
            setDescription(prod.description);
            setCareInstructions(prod.careInstructions);
            setBasePrice(String(prod.basePrice));
            setCompareAtPrice(prod.compareAtPrice ? String(prod.compareAtPrice) : '');
            setImages(prod.images);
            setIsFeatured(prod.isFeatured);
            setIsFlashSale(prod.isFlashSale);
            setIsActive(prod.isActive);
            setVariants(
              prod.variants.map((v) => ({
                id: v.id,
                sku: v.sku,
                colorName: v.colorName,
                colorHex: v.colorHex,
                size: v.size,
                price: String(v.price),
                stock: String(v.stock),
                isActive: v.isActive,
              }))
            );
          }
        } else if (cats.length > 0) {
          setCategoryId(cats[0].id);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void load();
    return () => {
      mounted = false;
    };
  }, [id, isNew]);

  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.85,
    });
    if (result.canceled || !result.assets[0]?.uri) return;

    setUploadingImage(true);
    try {
      const publicUrl = await repository.uploadProductImage(result.assets[0].uri);
      setImages((prev) => [...prev, publicUrl]);
      showToast('อัปโหลดรูปภาพเรียบร้อยแล้ว', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'อัปโหลดรูปไม่สำเร็จ', 'danger');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    setImages((prev) => [...prev, trimmed]);
    setImageUrlInput('');
  };

  const updateVariant = (index: number, patch: Partial<EditableVariant>) => {
    setVariants((prev) => prev.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  };

  const addVariantRow = () => {
    setVariants((prev) => [
      ...prev,
      {
        sku: `VL-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        colorName: 'ดำ Charcoal',
        colorHex: '#1F1F1F',
        size: 'L',
        price: basePrice || '1290',
        stock: '10',
        isActive: true,
      },
    ]);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      showToast('กรุณากรอกชื่อสินค้า', 'warning');
      return;
    }
    const parsedPrice = Number(basePrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      showToast('กรุณากรอกราคาสินค้าให้ถูกต้อง', 'warning');
      return;
    }
    if (variants.length === 0) {
      showToast('กรุณาระบุตัวเลือกสินค้า (สี/ไซส์) อย่างน้อย 1 รายการ', 'warning');
      return;
    }

    setSaving(true);
    try {
      await repository.upsertProductAdmin({
        id: isNew ? undefined : id,
        categoryId: categoryId || categories[0]?.id || 'cat-women',
        name,
        slug: slugify(name),
        description,
        careInstructions,
        sizeGuideType,
        basePrice: parsedPrice,
        compareAtPrice: compareAtPrice.trim() ? Number(compareAtPrice) : null,
        images,
        isFeatured,
        isFlashSale,
        isActive,
        variants: variants.map((v) => ({
          id: v.id,
          sku: v.sku || `VL-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
          colorName: v.colorName || 'มาตรฐาน',
          colorHex: v.colorHex || '#141413',
          size: v.size || 'One Size',
          price: Number(v.price) || parsedPrice,
          stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
          isActive: v.isActive,
        })),
      });
      showToast('บันทึกข้อมูลสินค้าเรียบร้อยแล้ว', 'success');
      router.back();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'danger', 4000);
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = () => {
    if (isNew || !id) return;
    Alert.alert('ซ่อนสินค้านี้จากหน้าร้าน?', 'ออเดอร์เดิมที่เคยสั่งสินค้านี้จะไม่ถูกลบ', [
      { text: 'ยกเลิก', style: 'cancel' },
      {
        text: 'ซ่อนสินค้า',
        style: 'destructive',
        onPress: async () => {
          await repository.deleteProductAdmin(id);
          showToast('ซ่อนสินค้าจากหน้าร้านแล้ว', 'default');
          router.back();
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.text} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: isNew ? 'เพิ่มสินค้าใหม่' : 'แก้ไขสินค้า' }} />

      <View style={styles.innerWrap}>
        {/* Images section */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.bodyBold, { color: colors.text }]}>รูปภาพสินค้า</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imgRow}>
            {images.map((uri, idx) => (
              <View key={`${uri}-${idx}`} style={styles.imgItem}>
                <Image
                  source={{ uri }}
                  style={[styles.previewImg, { backgroundColor: colors.imageCanvas }]}
                  contentFit="cover"
                />
                <Pressable
                  onPress={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  style={[styles.removeImgBtn, { backgroundColor: colors.danger }]}>
                  <Ionicons name="close" size={12} color="#FFFFFF" />
                </Pressable>
              </View>
            ))}
            <Pressable
              onPress={handlePickImage}
              disabled={uploadingImage}
              style={[styles.uploadBox, { borderColor: colors.borderStrong }]}>
              {uploadingImage ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <>
                  <Ionicons name="camera-outline" size={24} color={colors.textSecondary} />
                  <Text style={[Typography.micro, { color: colors.textSecondary }]}>
                    เลือกรูป
                  </Text>
                </>
              )}
            </Pressable>
          </ScrollView>

          <View style={styles.urlRow}>
            <Input
              containerStyle={styles.flex}
              placeholder="หรือวาง URL รูปภาพ https://..."
              value={imageUrlInput}
              onChangeText={setImageUrlInput}
              autoCapitalize="none"
            />
            <Button label="เพิ่ม" size="sm" variant="secondary" onPress={handleAddImageUrl} />
          </View>
        </View>

        {/* Basic Info */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.bodyBold, { color: colors.text }]}>ข้อมูลสินค้า</Text>
          <Input label="ชื่อสินค้า" value={name} onChangeText={setName} placeholder="เช่น เสื้อเชิ้ตลินิน..." />

          <View style={styles.chipSection}>
            <Text style={[Typography.captionBold, { color: colors.text }]}>หมวดหมู่</Text>
            <View style={styles.chipWrap}>
              {categories.map((cat) => {
                const selected = categoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategoryId(cat.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? colors.accent : colors.background,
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
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.chipSection}>
            <Text style={[Typography.captionBold, { color: colors.text }]}>ประเภทตารางไซส์</Text>
            <View style={styles.chipWrap}>
              {SIZE_GUIDE_TYPES.map((sg) => {
                const selected = sizeGuideType === sg.key;
                return (
                  <Pressable
                    key={sg.key}
                    onPress={() => setSizeGuideType(sg.key)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? colors.accent : colors.background,
                        borderColor: selected ? colors.accent : colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.captionBold,
                        { color: selected ? colors.accentText : colors.text },
                      ]}>
                      {sg.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.row}>
            <Input
              containerStyle={styles.flex}
              label="ราคาขาย (บาท)"
              keyboardType="numeric"
              value={basePrice}
              onChangeText={setBasePrice}
            />
            <Input
              containerStyle={styles.flex}
              label="ราคาเต็มขีดฆ่า (ถ้ามี)"
              keyboardType="numeric"
              value={compareAtPrice}
              onChangeText={setCompareAtPrice}
              placeholder="เว้นว่างได้"
            />
          </View>

          <Input
            label="รายละเอียดสินค้า"
            multiline
            value={description}
            onChangeText={setDescription}
            placeholder="อธิบายเนื้อผ้า ทรง และจุดเด่นของสินค้า"
          />
          <Input
            label="วิธีดูแลรักษา"
            value={careInstructions}
            onChangeText={setCareInstructions}
            placeholder="เช่น ซักน้ำเย็น แขวนตากในที่ร่ม"
          />

          <View style={styles.toggleRow}>
            <Text style={[Typography.body, { color: colors.text }]}>แสดงในสินค้าแนะนำ (Featured)</Text>
            <Switch value={isFeatured} onValueChange={setIsFeatured} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={[Typography.body, { color: colors.text }]}>เข้าร่วม Flash Sale</Text>
            <Switch value={isFlashSale} onValueChange={setIsFlashSale} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={[Typography.body, { color: colors.text }]}>เปิดขายบนหน้าร้าน</Text>
            <Switch value={isActive} onValueChange={setIsActive} />
          </View>
        </View>

        {/* Variants & Stock */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.rowBetween}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>
              ตัวเลือกสี / ไซส์ / สต็อก ({variants.length})
            </Text>
            <Button label="+ เพิ่มตัวเลือก" size="sm" variant="outline" onPress={addVariantRow} />
          </View>

          {variants.map((v, idx) => (
            <View
              key={v.id ?? `new-${idx}`}
              style={[styles.variantCard, { borderColor: colors.border, backgroundColor: colors.background }]}>
              <View style={styles.rowBetween}>
                <Text style={[Typography.captionBold, { color: colors.warmAccent }]}>
                  ตัวเลือก #{idx + 1}
                </Text>
                {variants.length > 1 ? (
                  <Pressable
                    onPress={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                    hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.row}>
                <Input
                  containerStyle={styles.flex}
                  label="ชื่อสี"
                  value={v.colorName}
                  onChangeText={(t) => updateVariant(idx, { colorName: t })}
                />
                <Input
                  containerStyle={styles.smallField}
                  label="โค้ดสี"
                  value={v.colorHex}
                  onChangeText={(t) => updateVariant(idx, { colorHex: t })}
                />
              </View>

              <View style={styles.row}>
                <Input
                  containerStyle={styles.smallField}
                  label="ไซส์"
                  value={v.size}
                  onChangeText={(t) => updateVariant(idx, { size: t })}
                />
                <Input
                  containerStyle={styles.flex}
                  label="ราคา (฿)"
                  keyboardType="numeric"
                  value={v.price}
                  onChangeText={(t) => updateVariant(idx, { price: t })}
                />
                <Input
                  containerStyle={styles.smallField}
                  label="สต็อก"
                  keyboardType="numeric"
                  value={v.stock}
                  onChangeText={(t) => updateVariant(idx, { stock: t })}
                />
              </View>

              <Input
                label="SKU"
                value={v.sku}
                onChangeText={(t) => updateVariant(idx, { sku: t })}
                autoCapitalize="characters"
              />
            </View>
          ))}
        </View>

        <Button label="บันทึกสินค้า" loading={saving} onPress={handleSave} fullWidth />
        {!isNew ? (
          <Button label="ซ่อนสินค้านี้จากหน้าร้าน" variant="ghost" onPress={handleArchive} fullWidth />
        ) : null}
      </View>
    </ScrollView>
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
  scrollContent: {
    padding: Spacing.three,
    paddingBottom: Spacing.five,
    alignItems: 'center',
  },
  innerWrap: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  card: {
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.twoHalf,
  },
  imgRow: {
    gap: Spacing.two,
    alignItems: 'center',
  },
  imgItem: {
    position: 'relative',
  },
  previewImg: {
    width: 82,
    height: 104,
    borderRadius: Radius.sm,
  },
  removeImgBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadBox: {
    width: 82,
    height: 104,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  urlRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  chipSection: {
    gap: 6,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  variantCard: {
    padding: Spacing.twoHalf,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.two,
  },
  smallField: {
    width: 96,
  },
  flex: {
    flex: 1,
  },
});
