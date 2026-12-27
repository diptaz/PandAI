import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, radius, spacing, typography } from '../theme/tokens';
import PrimaryButton from './PrimaryButton';

const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatShortDateID(date) {
  return `${SHORT_DAYS[date.getDay()]}, ${date.getDate()} ${SHORT_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function buildUpcomingDays(count = 30) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d;
  });
}

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// Simple, cross-platform date picker bottom sheet (next 30 days) for Deadline selection.
export default function DatePickerSheet({ visible, value, onCancel, onConfirm }) {
  const insets = useSafeAreaInsets();
  const days = useMemo(() => buildUpcomingDays(30), []);
  const [selected, setSelected] = useState(() => value || days[1]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel="Tutup" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text style={styles.title}>Pilih Tanggal Deadline</Text>
          <Text style={styles.preview}>{formatShortDateID(selected)}</Text>
        </View>

        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {days.map((d, idx) => {
            const active = sameDay(d, selected);
            const tag = idx === 0 ? 'Hari ini' : idx === 1 ? 'Besok' : `${idx} hari lagi`;
            return (
              <Pressable
                key={d.toISOString()}
                onPress={() => setSelected(d)}
                style={[styles.row, active && styles.rowActive]}
              >
                <Text style={[styles.dateText, active && styles.textActive]}>
                  {formatShortDateID(d)}
                </Text>
                <Text style={[styles.tagText, active && styles.tagActive]}>{tag}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.actions}>
          <Pressable onPress={onCancel} style={styles.cancel}>
            <Text style={[typography.labelButton, { color: colors.inkSecondary }]}>Batal</Text>
          </Pressable>
          <PrimaryButton label="Pilih" style={styles.confirm} onPress={() => onConfirm(selected)} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(32, 42, 37, 0.4)' },
  sheet: {
    maxHeight: '72%',
    paddingTop: 20,
    paddingHorizontal: 20,
    gap: spacing.sm,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.surfaceCanvas,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    marginTop: -8,
    marginBottom: spacing.sm,
    borderRadius: 2,
    backgroundColor: colors.borderHairline,
  },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { fontFamily: fonts.jakartaBold, fontSize: 15, lineHeight: 21, color: colors.inkPrimary },
  preview: { fontFamily: fonts.jakartaBold, fontSize: 14, lineHeight: 20, color: colors.brandPrimary },
  list: { maxHeight: 300 },
  listContent: { gap: 8, paddingVertical: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderHairline,
  },
  rowActive: {
    backgroundColor: colors.brandPrimary,
    borderColor: colors.brandPrimary,
  },
  dateText: { fontFamily: fonts.jakartaSemiBold, fontSize: 14, color: colors.inkPrimary },
  textActive: { color: colors.brandOnPrimary },
  tagText: { fontFamily: fonts.jakartaMedium, fontSize: 12, color: colors.inkSecondary },
  tagActive: { color: colors.splashTagline },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  cancel: { height: 52, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  confirm: { flex: 1 },
});
