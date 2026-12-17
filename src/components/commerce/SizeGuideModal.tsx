import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SizeGuideCategory } from '@/types/commerce';

interface SizeGuideModalProps {
  visible: boolean;
  onClose: () => void;
  category: SizeGuideCategory;
}

const GUIDE_DATA: Record<
  SizeGuideCategory,
  {
    title: string;
    note: string;
    headers: string[];
    rows: string[][];
  }
> = {
  tops: {
    title: 'ตารางไซส์เสื้อ / เสื้อคลุม (นิ้ว)',
    note: 'วัดจากขนาดหน้าผ้าจริง แนะนำเผื่อความสบาย 2–4 นิ้วจากรอบอกจริง (ทรง Relaxed Fit)',
    headers: ['ไซส์', 'รอบอก', 'ไหล่กว้าง', 'ความยาว'],
    rows: [
      ['S', '38–40"', '17.5"', '26.5"'],
      ['M', '41–43"', '18.5"', '27.5"'],
      ['L', '44–46"', '19.5"', '28.5"'],
      ['XL', '47–49"', '20.5"', '29.5"'],
    ],
  },
  bottoms: {
    title: 'ตารางไซส์กางเกง (นิ้ว)',
    note: 'วัดรอบเอวสูงบริเวณเหนือสะดือ 1 นิ้ว ความคลาดเคลื่อนจากการตัดเย็บ ±0.5 นิ้ว',
    headers: ['ไซส์', 'รอบเอว', 'สะโพก', 'ความยาว'],
    rows: [
      ['S', '26–27"', '36–37"', '39.5"'],
      ['M', '28–29"', '38–39"', '40.0"'],
      ['L', '30–32"', '40–42"', '40.5"'],
      ['XL', '33–35"', '43–45"', '41.0"'],
    ],
  },
  shoes: {
    title: 'ตารางไซส์รองเท้า (EU / ซม.)',
    note: 'แนะนำวัดความยาวเท้าจากส้นถึงปลายนิ้วที่ยาวที่สุด หากหน้าเท้ากว้างควรเผื่อ 1 ไซส์',
    headers: ['EU', 'ความยาวเท้า (ซม.)', 'US (ญ)', 'US (ช)'],
    rows: [
      ['EU 38', '24.0 ซม.', '7.5', '6.0'],
      ['EU 39', '24.5 ซม.', '8.0', '6.5'],
      ['EU 40', '25.5 ซม.', '9.0', '7.5'],
      ['EU 41', '26.0 ซม.', '9.5', '8.0'],
      ['EU 42', '26.8 ซม.', '10.5', '9.0'],
      ['EU 43', '27.5 ซม.', '11.0', '10.0'],
    ],
  },
  bags: {
    title: 'ขนาดกระเป๋า (ซม.)',
    note: 'รุ่น Work Tote รองรับแล็ปท็อปขนาดสูงสุด 15 นิ้ว รุ่น Crossbody รองรับโทรศัพท์ทุกรุ่น',
    headers: ['ทรง', 'กว้าง', 'สูง', 'ลึก'],
    rows: [
      ['Work Tote', '38 ซม.', '31 ซม.', '13 ซม.'],
      ['Crossbody', '22 ซม.', '15 ซม.', '7 ซม.'],
    ],
  },
  accessories: {
    title: 'ขนาดแอ็กเซสซอรี (One Size)',
    note: 'ออกแบบเป็นขนาดมาตรฐานสวมใส่ได้ทุกสรีระ (ปรับขนาดสาย/แป้นจมูกได้)',
    headers: ['ประเภท', 'ขนาดมาตรฐาน'],
    rows: [
      ['หมวกแก๊ป', 'รอบศีรษะ 55–61 ซม. (สายปรับได้)'],
      ['แว่นกันแดด', 'หน้าเลนส์ 50 มม. / สะพานจมูก 20 มม. / ขาแว่น 145 มม.'],
    ],
  },
};

export function SizeGuideModal({ visible, onClose, category }: SizeGuideModalProps) {
  const colors = useTheme();
  const data = GUIDE_DATA[category] ?? GUIDE_DATA.tops;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ปิดตารางไซส์"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
        />
        <View
          accessibilityViewIsModal
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.titleRow}>
              <Ionicons name="resize-outline" size={20} color={colors.text} />
              <Text style={[Typography.subtitle, styles.titleText, { color: colors.text }]}>
                {data.title}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ปิดตารางไซส์"
              onPress={onClose}
              hitSlop={10}
              style={[styles.closeBtn, WebPointerStyle]}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            <View style={[styles.table, { borderColor: colors.border }]}>
              <View style={[styles.tableRow, { backgroundColor: colors.surfaceSubtle }]}>
                {data.headers.map((h) => (
                  <Text
                    key={h}
                    style={[Typography.captionBold, styles.cell, { color: colors.text }]}>
                    {h}
                  </Text>
                ))}
              </View>
              {data.rows.map((row, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.tableRow,
                    { borderTopWidth: 1, borderTopColor: colors.border },
                  ]}>
                  {row.map((val, cIdx) => (
                    <Text
                      key={cIdx}
                      style={[
                        cIdx === 0 ? Typography.captionBold : Typography.caption,
                        styles.cell,
                        { color: cIdx === 0 ? colors.text : colors.textSecondary },
                      ]}>
                      {val}
                    </Text>
                  ))}
                </View>
              ))}
            </View>

            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              หมายเหตุ: {data.note}
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.three,
  },
  card: {
    width: '100%',
    maxWidth: 560,
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    padding: Spacing.three,
    borderBottomWidth: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
  },
  titleText: {
    flex: 1,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: Spacing.three,
    gap: Spacing.three,
  },
  table: {
    borderWidth: 1,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: Spacing.two,
  },
  cell: {
    flex: 1,
    textAlign: 'center',
  },
});
