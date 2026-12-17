import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MaxContentWidth, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repository } from '@/services/repositories';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import type { Banner, Coupon, CouponDiscountType } from '@/types/commerce';
import { formatTHB } from '@/utils/format';

type SectionTab = 'coupons' | 'banners' | 'settings';

export default function AdminPromotionsSettingsScreen() {
  const colors = useTheme();
  const storeSettings = useAuthStore((s) => s.storeSettings);
  const refreshSettings = useAuthStore((s) => s.refreshSettings);
  const showToast = useToastStore((s) => s.show);

  const [tab, setTab] = useState<SectionTab>('coupons');
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);

  // New coupon form
  const [cpCode, setCpCode] = useState('');
  const [cpTitle, setCpTitle] = useState('');
  const [cpType, setCpType] = useState<CouponDiscountType>('percent');
  const [cpValue, setCpValue] = useState('10');
  const [cpMinSpend, setCpMinSpend] = useState('500');
  const [cpMaxDiscount, setCpMaxDiscount] = useState('300');

  // New banner form
  const [bnTitle, setBnTitle] = useState('');
  const [bnSubtitle, setBnSubtitle] = useState('');
  const [bnBadge, setBnBadge] = useState('PROMOTION');
  const [bnImageUrl, setBnImageUrl] = useState(
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=85'
  );

  // Store settings form
  const [storeName, setStoreName] = useState(storeSettings.storeName);
  const [stdFee, setStdFee] = useState(String(storeSettings.standardShippingFee));
  const [expFee, setExpFee] = useState(String(storeSettings.expressShippingFee));
  const [freeThreshold, setFreeThreshold] = useState(String(storeSettings.freeShippingThreshold));
  const [qrExpiry, setQrExpiry] = useState(String(storeSettings.promptpayExpiryMinutes));
  const [promptpayId, setPromptpayId] = useState(storeSettings.promptpayId);
  const [promptpayAccountName, setPromptpayAccountName] = useState(
    storeSettings.promptpayAccountName
  );
  const [bankName, setBankName] = useState(storeSettings.bankName);
  const [bankAccountNumber, setBankAccountNumber] = useState(storeSettings.bankAccountNumber);
  const [bankAccountName, setBankAccountName] = useState(storeSettings.bankAccountName);
  const [contactLine, setContactLine] = useState(storeSettings.contactLineUrl);
  const [contactPhone, setContactPhone] = useState(storeSettings.contactPhone);
  const [contactEmail, setContactEmail] = useState(storeSettings.contactEmail);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    const [c, b, s] = await Promise.all([
      repository.getCoupons(true),
      repository.getBanners(true),
      repository.getStoreSettings(),
    ]);
    setCoupons(c);
    setBanners(b);
    setStoreName(s.storeName);
    setStdFee(String(s.standardShippingFee));
    setExpFee(String(s.expressShippingFee));
    setFreeThreshold(String(s.freeShippingThreshold));
    setQrExpiry(String(s.promptpayExpiryMinutes));
    setPromptpayId(s.promptpayId);
    setPromptpayAccountName(s.promptpayAccountName);
    setBankName(s.bankName);
    setBankAccountNumber(s.bankAccountNumber);
    setBankAccountName(s.bankAccountName);
    setContactLine(s.contactLineUrl);
    setContactPhone(s.contactPhone);
    setContactEmail(s.contactEmail);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  const handleCreateCoupon = async () => {
    if (!cpCode.trim() || !cpTitle.trim()) {
      showToast('กรุณากรอกรหัสโค้ดและชื่อคูปอง', 'warning');
      return;
    }
    setSaving(true);
    try {
      await repository.upsertCouponAdmin({
        code: cpCode,
        title: cpTitle,
        discountType: cpType,
        discountValue: Number(cpValue) || 10,
        minSpend: Number(cpMinSpend) || 0,
        maxDiscount: cpType === 'percent' && cpMaxDiscount.trim() ? Number(cpMaxDiscount) : null,
        usageLimit: 500,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 90).toISOString(),
        isActive: true,
      });
      setCpCode('');
      setCpTitle('');
      showToast('สร้างคูปองส่วนลดเรียบร้อยแล้ว', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'สร้างคูปองไม่สำเร็จ', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCoupon = async (coupon: Coupon) => {
    await repository.upsertCouponAdmin({
      ...coupon,
      isActive: !coupon.isActive,
    });
    await loadAll();
  };

  const handleCreateBanner = async () => {
    if (!bnTitle.trim() || !bnImageUrl.trim()) {
      showToast('กรุณากรอกหัวข้อและ URL รูปแบนเนอร์', 'warning');
      return;
    }
    setSaving(true);
    try {
      await repository.upsertBannerAdmin({
        title: bnTitle,
        subtitle: bnSubtitle,
        badgeText: bnBadge,
        imageUrl: bnImageUrl,
        targetCategorySlug: null,
        targetProductId: null,
        sortOrder: banners.length + 1,
        isActive: true,
      });
      setBnTitle('');
      setBnSubtitle('');
      showToast('เพิ่มแบนเนอร์หน้าแรกเรียบร้อยแล้ว', 'success');
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!promptpayId.trim()) {
      showToast('กรุณากรอกเลขพร้อมเพย์ของร้าน', 'warning');
      return;
    }
    setSaving(true);
    try {
      await repository.updateStoreSettingsAdmin({
        storeName: storeName.trim() || 'VELA STUDIO',
        standardShippingFee: Math.max(0, Number(stdFee) || 0),
        expressShippingFee: Math.max(0, Number(expFee) || 0),
        freeShippingThreshold: Math.max(0, Number(freeThreshold) || 0),
        promptpayExpiryMinutes: Math.max(5, Math.min(60, Number(qrExpiry) || 15)),
        promptpayId: promptpayId.trim(),
        promptpayAccountName: promptpayAccountName.trim() || storeName.trim() || 'VELA STUDIO',
        bankName: bankName.trim(),
        bankAccountNumber: bankAccountNumber.trim(),
        bankAccountName: bankAccountName.trim(),
        contactLineUrl: contactLine.trim(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim(),
      });
      await refreshSettings();
      showToast('บันทึกการตั้งค่าร้านค้าเรียบร้อยแล้ว', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled">
      <View style={styles.innerWrap}>
        {/* Segment Tabs */}
        <View style={styles.segRow}>
          {[
            { key: 'coupons' as const, label: 'คูปองส่วนลด' },
            { key: 'banners' as const, label: 'แบนเนอร์' },
            { key: 'settings' as const, label: 'พร้อมเพย์ & ตั้งค่า' },
          ].map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setTab(item.key)}
                style={[
                  styles.segBtn,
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
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'coupons' ? (
          <>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[Typography.bodyBold, { color: colors.text }]}>สร้างโค้ดส่วนลดใหม่</Text>
              <Input
                label="โค้ดส่วนลด"
                placeholder="เช่น NEWYEAR15"
                autoCapitalize="characters"
                value={cpCode}
                onChangeText={setCpCode}
              />
              <Input
                label="คำอธิบายคูปอง"
                placeholder="เช่น ลด 15% เมื่อช้อปครบ ฿1,000"
                value={cpTitle}
                onChangeText={setCpTitle}
              />
              <View style={styles.row}>
                {(['percent', 'fixed'] as const).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => setCpType(t)}
                    style={[
                      styles.chip,
                      styles.flex,
                      {
                        backgroundColor: cpType === t ? colors.accent : colors.background,
                        borderColor: cpType === t ? colors.accent : colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.captionBold,
                        { color: cpType === t ? colors.accentText : colors.text },
                      ]}>
                      {t === 'percent' ? 'ลดเป็น %' : 'ลดเป็นบาท (฿)'}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.row}>
                <Input
                  containerStyle={styles.flex}
                  label={cpType === 'percent' ? 'ส่วนลด (%)' : 'ส่วนลด (฿)'}
                  keyboardType="numeric"
                  value={cpValue}
                  onChangeText={setCpValue}
                />
                <Input
                  containerStyle={styles.flex}
                  label="ยอดขั้นต่ำ (฿)"
                  keyboardType="numeric"
                  value={cpMinSpend}
                  onChangeText={setCpMinSpend}
                />
                {cpType === 'percent' ? (
                  <Input
                    containerStyle={styles.flex}
                    label="ลดสูงสุด (฿)"
                    keyboardType="numeric"
                    value={cpMaxDiscount}
                    onChangeText={setCpMaxDiscount}
                  />
                ) : null}
              </View>
              <Button label="เพิ่มคูปอง" loading={saving} onPress={handleCreateCoupon} fullWidth />
            </View>

            <View style={styles.list}>
              {coupons.map((c) => (
                <View
                  key={c.id}
                  style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <View style={styles.rowCenter}>
                        <Text style={[Typography.subtitle, { color: colors.text }]}>{c.code}</Text>
                        <Badge label={c.isActive ? 'ใช้งานอยู่' : 'ปิดไว้'} tone={c.isActive ? 'success' : 'neutral'} />
                      </View>
                      <Text style={[Typography.caption, { color: colors.textSecondary }]}>{c.title}</Text>
                      <Text style={[Typography.micro, { color: colors.textMuted }]}>
                        ขั้นต่ำ {formatTHB(c.minSpend)} • ใช้ไปแล้ว {c.usedCount} ครั้ง
                      </Text>
                    </View>
                    <Switch value={c.isActive} onValueChange={() => void handleToggleCoupon(c)} />
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {tab === 'banners' ? (
          <>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[Typography.bodyBold, { color: colors.text }]}>เพิ่มแบนเนอร์หน้าแรก</Text>
              <Input label="หัวข้อแบนเนอร์" value={bnTitle} onChangeText={setBnTitle} placeholder="เช่น WINTER CAPSULE" />
              <Input label="คำบรรยายย่อย" value={bnSubtitle} onChangeText={setBnSubtitle} placeholder="คำอธิบายสั้นๆ" />
              <Input label="ป้าย Badge" value={bnBadge} onChangeText={setBnBadge} placeholder="NEW DROP" />
              <Input label="URL รูปภาพ" value={bnImageUrl} onChangeText={setBnImageUrl} autoCapitalize="none" />
              <Button label="เพิ่มแบนเนอร์" loading={saving} onPress={handleCreateBanner} fullWidth />
            </View>

            <View style={styles.list}>
              {banners.map((b) => (
                <View
                  key={b.id}
                  style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.bannerRow}>
                    <Image
                      source={{ uri: b.imageUrl }}
                      style={[styles.bannerThumb, { backgroundColor: colors.imageCanvas }]}
                      contentFit="cover"
                    />
                    <View style={styles.flex}>
                      <Text style={[Typography.bodyBold, { color: colors.text }]} numberOfLines={1}>
                        {b.title.replace('\n', ' ')}
                      </Text>
                      <Text style={[Typography.caption, { color: colors.textSecondary }]} numberOfLines={2}>
                        {b.subtitle}
                      </Text>
                    </View>
                    <Pressable
                      onPress={async () => {
                        await repository.deleteBannerAdmin(b.id);
                        showToast('ลบแบนเนอร์แล้ว', 'default');
                        await loadAll();
                      }}
                      hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color={colors.danger} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {tab === 'settings' ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[Typography.bodyBold, { color: colors.text }]}>
              บัญชีรับเงิน PromptPay และธนาคาร
            </Text>
            <Input
              label="เลขพร้อมเพย์ (เบอร์โทร 10 หลัก หรือเลขบัตร/นิติบุคคล 13 หลัก)"
              placeholder="0986020470"
              keyboardType="numeric"
              value={promptpayId}
              onChangeText={setPromptpayId}
            />
            <Input
              label="ชื่อบัญชีรับเงินพร้อมเพย์"
              placeholder="ชื่อบัญชีที่แสดงใต้ QR"
              value={promptpayAccountName}
              onChangeText={setPromptpayAccountName}
            />
            <Input
              label="ชื่อธนาคาร (ไม่บังคับ — ถ้ากรอกจะแสดงกล่องเลขบัญชีใต้ QR)"
              placeholder="เช่น ธนาคารกสิกรไทย"
              value={bankName}
              onChangeText={setBankName}
            />
            <Input
              label="เลขที่บัญชีธนาคาร (ไม่บังคับ)"
              placeholder="เช่น 123-4-56789-0"
              value={bankAccountNumber}
              onChangeText={setBankAccountNumber}
            />
            <Input
              label="ชื่อบัญชีธนาคาร (ไม่บังคับ)"
              placeholder="เช่น นายสมชาย ใจดี"
              value={bankAccountName}
              onChangeText={setBankAccountName}
            />

            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Text style={[Typography.bodyBold, { color: colors.text }]}>ตั้งค่าร้านค้าและค่าจัดส่ง</Text>
            <Input label="ชื่อร้านค้า" value={storeName} onChangeText={setStoreName} />
            <View style={styles.row}>
              <Input
                containerStyle={styles.flex}
                label="ค่าส่งธรรมดา (฿)"
                keyboardType="numeric"
                value={stdFee}
                onChangeText={setStdFee}
              />
              <Input
                containerStyle={styles.flex}
                label="ค่าส่งด่วน (฿)"
                keyboardType="numeric"
                value={expFee}
                onChangeText={setExpFee}
              />
            </View>
            <View style={styles.row}>
              <Input
                containerStyle={styles.flex}
                label="ส่งธรรมดาฟรีเมื่อครบ (฿)"
                keyboardType="numeric"
                value={freeThreshold}
                onChangeText={setFreeThreshold}
              />
              <Input
                containerStyle={styles.flex}
                label="อายุ QR PromptPay (นาที)"
                keyboardType="numeric"
                value={qrExpiry}
                onChangeText={setQrExpiry}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Text style={[Typography.bodyBold, { color: colors.text }]}>
              ช่องทางติดต่อร้านค้า (แสดงในหน้าออเดอร์และโปรไฟล์)
            </Text>
            <Input
              label="ลิงก์ LINE Official Account"
              value={contactLine}
              onChangeText={setContactLine}
              autoCapitalize="none"
            />
            <Input
              label="เบอร์โทรศัพท์ร้าน"
              value={contactPhone}
              onChangeText={setContactPhone}
              keyboardType="phone-pad"
            />
            <Input
              label="อีเมลฝ่ายบริการลูกค้า"
              value={contactEmail}
              onChangeText={setContactEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />

            <Button
              label="บันทึกการตั้งค่าร้านค้า"
              loading={saving}
              onPress={handleSaveSettings}
              fullWidth
            />
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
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
  segRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  segBtn: {
    flex: 1,
    height: 40,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  card: {
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.twoHalf,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  chip: {
    height: 40,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: Spacing.two,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  bannerThumb: {
    width: 72,
    height: 48,
    borderRadius: Radius.xs,
  },
  divider: {
    height: 1,
    marginVertical: 4,
  },
  flex: {
    flex: 1,
  },
});
