import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, radius, spacing, typography } from '../theme/tokens';
import PrimaryButton from './PrimaryButton';

const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

// Bottom sheet for picking an "HH:mm" time in 5-minute steps. Plain JS so it
// works the same in Expo Go and the web preview.
// Not in Figma — the design only shows the pencil "Edit time" affordance.
export default function TimePickerSheet({ visible, title, value, accent, onCancel, onConfirm }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // 6 chips per row: sheet padding 20 each side, 5 gaps of 8px.
  const chipWidth = Math.floor((width - 40 - 5 * 8) / 6);
  const [hour, setHour] = useState('00');
  const [minute, setMinute] = useState('00');

  useEffect(() => {
    if (!visible || !value) return;
    const [h, m] = value.split(':');
    setHour(h);
    // Snap odd minutes (e.g. from the server) to the 5-minute grid.
    setMinute(String(Math.round(Number(m) / 5) * 5 % 60).padStart(2, '0'));
  }, [visible, value]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel="Tutup" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Text style={[styles.preview, accent && { color: accent }]}>
            {hour}:{minute}
          </Text>
        </View>

        <Text style={styles.groupLabel}>Jam</Text>
        <View style={styles.grid}>
          {HOURS.map((h) => (
            <Chip key={h} label={h} width={chipWidth} selected={h === hour} onPress={() => setHour(h)} />
          ))}
        </View>

        <Text style={styles.groupLabel}>Menit</Text>
        <View style={styles.grid}>
          {MINUTES.map((m) => (
            <Chip key={m} label={m} width={chipWidth} selected={m === minute} onPress={() => setMinute(m)} />
          ))}
        </View>

        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancel}>
            <Text style={[typography.labelButton, { color: colors.inkSecondary }]}>Batal</Text>
          </Pressable>
          <PrimaryButton
            label="Pilih"
            style={styles.confirm}
            onPress={() => onConfirm(`${hour}:${minute}`)}
          />
        </View>
      </View>
    </Modal>
  );
}

function Chip({ label, width, selected, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { width }, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(32, 42, 37, 0.4)' },
  sheet: {
    paddingTop: 20,
    paddingHorizontal: 20,
    gap: spacing.sm,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.surfaceCanvas,
  },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { fontFamily: fonts.jakartaBold, fontSize: 15, lineHeight: 21, color: colors.inkPrimary },
  preview: { fontFamily: fonts.jakartaBold, fontSize: 20, lineHeight: 26, color: colors.brandPrimary },
  groupLabel: { ...typography.captionMeta, marginTop: spacing.xs },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    marginTop: -8,
    marginBottom: spacing.sm,
    borderRadius: 2,
    backgroundColor: colors.borderHairline,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    backgroundColor: colors.surfaceCard,
  },
  chipSelected: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { fontFamily: fonts.jakartaSemiBold, fontSize: 14, color: colors.inkPrimary },
  chipTextSelected: { color: colors.brandOnPrimary },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md },
  cancel: { height: 52, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  confirm: { flex: 1 },
});
