import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import { isSafeExternalUrl } from '@/utils/security';

interface ContactStoreSheetProps {
  visible: boolean;
  onClose: () => void;
  contextOrderNumber?: string;
}

const SAFE_TEL_OR_MAILTO_RE = /^(?:tel:[+0-9#*,-]{3,25}|mailto:[^\s@]+@[^\s@]+\.[^\s@]+(?:\?[^\r\n]*)?)$/i;

export function ContactStoreSheet({
  visible,
  onClose,
  contextOrderNumber,
}: ContactStoreSheetProps) {
  const { colors, scheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const settings = useAuthStore((s) => s.storeSettings);
  const showToast = useToastStore((s) => s.show);

  const openUrlSafe = async (url: string, fallbackCopy: string) => {
    const trimmed = url.trim();
    if (isSafeExternalUrl(trimmed) || SAFE_TEL_OR_MAILTO_RE.test(trimmed)) {
      try {
        const canOpen = await Linking.canOpenURL(trimmed);
        if (canOpen) {
          await Linking.openURL(trimmed);
          return;
        }
      } catch {
        // Fallback to clipboard copy below
      }
    }
    try {
      await Clipboard.setStringAsync(fallbackCopy);
      showToast(`คัดลอก ${fallbackCopy} แล้ว`, 'success');
    } catch {
      showToast(`ข้อมูลติดต่อ: ${fallbackCopy}`, 'default');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ปิดหน้าต่างติดต่อร้านค้า"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: Math.max(insets.bottom + Spacing.three, Spacing.five),
            },
          ]}>
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
          </View>

          <View style={styles.headerRow}>
            <View style={styles.header}>
              <Text style={[Typography.subtitle, { color: colors.text }]}>
                ติดต่อร้านค้า {settings.storeName}
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                {contextOrderNumber
                  ? `สอบถามเกี่ยวกับออเดอร์ ${contextOrderNumber} หรือแจ้งปัญหาพัสดุได้ทุกวัน 09:00–20:00 น.`
                  : 'สอบถามข้อมูลไซส์สินค้า การจัดส่ง หรือแจ้งปัญหาได้ทุกวัน 09:00–20:00 น.'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ปิดหน้าต่างติดต่อร้านค้า"
              onPress={onClose}
              hitSlop={10}
              style={[styles.closeBtn, WebPointerStyle]}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.rows}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`ติดต่อทาง LINE Official Account ${settings.contactLineUrl}`}
              onPress={() => void openUrlSafe(settings.contactLineUrl, settings.contactLineUrl)}
              style={[styles.actionRow, WebPointerStyle, { borderColor: colors.border }]}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: scheme === 'dark' ? '#133320' : '#E6F7EB' },
                ]}>
                <Ionicons name="chatbubble-ellipses" size={20} color="#06C755" />
              </View>
              <View style={styles.rowText}>
                <Text style={[Typography.bodyBold, { color: colors.text }]}>
                  LINE Official Account
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]} numberOfLines={1}>
                  {settings.contactLineUrl}
                </Text>
              </View>
              <Ionicons name="open-outline" size={18} color={colors.textMuted} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`โทรหาทางร้าน ${settings.contactPhone}`}
              onPress={() =>
                void openUrlSafe(
                  `tel:${settings.contactPhone.replace(/[^0-9+]/g, '')}`,
                  settings.contactPhone
                )
              }
              style={[styles.actionRow, WebPointerStyle, { borderColor: colors.border }]}>
              <View style={[styles.iconBox, { backgroundColor: colors.surfaceSubtle }]}>
                <Ionicons name="call" size={20} color={colors.text} />
              </View>
              <View style={styles.rowText}>
                <Text style={[Typography.bodyBold, { color: colors.text }]}>โทรศัพท์</Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {settings.contactPhone}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`ส่งอีเมลถึงทางร้าน ${settings.contactEmail}`}
              onPress={() =>
                void openUrlSafe(
                  `mailto:${settings.contactEmail}${
                    contextOrderNumber
                      ? `?subject=${encodeURIComponent(`สอบถามออเดอร์ ${contextOrderNumber}`)}`
                      : ''
                  }`,
                  settings.contactEmail
                )
              }
              style={[styles.actionRow, WebPointerStyle, { borderColor: colors.border }]}>
              <View style={[styles.iconBox, { backgroundColor: colors.surfaceSubtle }]}>
                <Ionicons name="mail" size={20} color={colors.text} />
              </View>
              <View style={styles.rowText}>
                <Text style={[Typography.bodyBold, { color: colors.text }]}>อีเมล</Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {settings.contactEmail}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 540,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: Radius.pill,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  header: {
    flex: 1,
    gap: 4,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rows: {
    gap: Spacing.twoHalf,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
});
