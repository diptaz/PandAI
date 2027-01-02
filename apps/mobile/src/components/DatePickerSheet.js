import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, radius, spacing, typography } from '../theme/tokens';
import PrimaryButton from './PrimaryButton';

const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const FULL_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatShortDateID(date) {
  return `${SHORT_DAYS[date.getDay()]}, ${date.getDate()} ${SHORT_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// Builds 7-column calendar cells for (year, monthIndex), with leading nulls.
function buildMonthCells(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(year, monthIndex, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

// Monthly calendar grid date picker (Google Forms / native calendar style).
export default function DatePickerSheet({
  visible,
  value,
  title = 'Pilih Tanggal Deadline',
  allowPast = false,
  onCancel,
  onConfirm,
}) {
  const insets = useSafeAreaInsets();
  const today = useMemo(() => startOfDay(new Date()), []);

  const [selected, setSelected] = useState(() => startOfDay(value || today));
  const [viewYear, setViewYear] = useState(() => (value || today).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => (value || today).getMonth());

  useEffect(() => {
    if (!visible) return;
    const base = startOfDay(value || today);
    setSelected(base);
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
  }, [visible, value, today]);

  const cells = useMemo(() => buildMonthCells(viewYear, viewMonth), [viewYear, viewMonth]);
  const weeks = useMemo(() => {
    const rows = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
    return rows;
  }, [cells]);

  const canGoPrev =
    allowPast ||
    viewYear > today.getFullYear() ||
    (viewYear === today.getFullYear() && viewMonth > today.getMonth());

  const goPrevMonth = () => {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel="Tutup" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.preview}>{formatShortDateID(selected)}</Text>
        </View>

        <View style={styles.calendarCard}>
          {/* Month navigation header */}
          <View style={styles.monthBar}>
            <Pressable
              onPress={goPrevMonth}
              disabled={!canGoPrev}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Bulan sebelumnya"
              style={({ pressed }) => [
                styles.navBtn,
                !canGoPrev && styles.navBtnDisabled,
                pressed && canGoPrev && styles.pressed,
              ]}
            >
              <Text style={styles.navArrow}>‹</Text>
            </Pressable>

            <Text style={styles.monthTitle}>
              {FULL_MONTHS[viewMonth]} {viewYear}
            </Text>

            <Pressable
              onPress={goNextMonth}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Bulan berikutnya"
              style={({ pressed }) => [styles.navBtn, pressed && styles.pressed]}
            >
              <Text style={styles.navArrow}>›</Text>
            </Pressable>
          </View>

          {/* Weekday headers */}
          <View style={styles.weekRow}>
            {SHORT_DAYS.map((day) => (
              <View key={day} style={styles.dayHeaderCell}>
                <Text style={styles.dayHeaderText}>{day}</Text>
              </View>
            ))}
          </View>

          {/* Calendar date grid */}
          <View style={styles.grid}>
            {weeks.map((week, wIdx) => (
              <View key={wIdx} style={styles.weekRow}>
                {week.map((cell, cIdx) => {
                  if (!cell) {
                    return <View key={cIdx} style={styles.dayCell} />;
                  }
                  const isPast = !allowPast && cell.getTime() < today.getTime();
                  const isSelected = sameDay(cell, selected);
                  const isToday = sameDay(cell, today);

                  return (
                    <Pressable
                      key={cell.toISOString()}
                      disabled={isPast}
                      onPress={() => setSelected(cell)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected, disabled: isPast }}
                      accessibilityLabel={formatShortDateID(cell)}
                      style={styles.dayCell}
                    >
                      <View
                        style={[
                          styles.dayCircle,
                          isToday && !isSelected && styles.dayToday,
                          isSelected && styles.daySelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayText,
                            isPast && styles.dayPastText,
                            isToday && !isSelected && styles.dayTodayText,
                            isSelected && styles.daySelectedText,
                          ]}
                        >
                          {cell.getDate()}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </View>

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
  calendarCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    padding: spacing.md,
    gap: 10,
    marginTop: spacing.xs,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  monthTitle: {
    fontFamily: fonts.fredokaSemiBold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.inkPrimary,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceCanvas,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnDisabled: { opacity: 0.32 },
  navArrow: {
    fontFamily: fonts.jakartaBold,
    fontSize: 20,
    lineHeight: 22,
    color: colors.inkPrimary,
    marginTop: -2,
  },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dayHeaderCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  dayHeaderText: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  grid: { gap: 4 },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
  },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayToday: {
    borderWidth: 1.5,
    borderColor: colors.brandPrimary,
    backgroundColor: colors.courseSageBg,
  },
  daySelected: {
    backgroundColor: colors.brandPrimary,
  },
  dayText: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 14,
    color: colors.inkPrimary,
  },
  dayPastText: {
    color: colors.inkPlaceholder,
    opacity: 0.4,
  },
  dayTodayText: {
    color: colors.courseSageText,
    fontFamily: fonts.jakartaBold,
  },
  daySelectedText: {
    color: colors.brandOnPrimary,
    fontFamily: fonts.jakartaBold,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  cancel: { height: 52, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  confirm: { flex: 1 },
  pressed: { opacity: 0.7 },
});
