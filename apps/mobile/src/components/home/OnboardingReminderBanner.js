import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors, fonts, radius, spacing, typography } from '../../theme/tokens';

function CalendarIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Rect x="3.5" y="5" width="17" height="15.5" rx="3" stroke="#734F12" strokeWidth="2" />
      <Path
        d="M8 3V7M16 3V7M3.5 10H20.5"
        stroke="#734F12"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <Circle cx="9" cy="14.5" r="1.2" fill="#734F12" />
      <Circle cx="15" cy="14.5" r="1.2" fill="#734F12" />
    </Svg>
  );
}

function CheckIcon() {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12.5L9.5 17L19 7.5"
        stroke={colors.courseSageText}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function PendingDotIcon() {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="8" stroke={colors.courseHoneyAccent} strokeWidth="2.4" />
    </Svg>
  );
}

function ArrowRightIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12H19M13 6L19 12L13 18"
        stroke={colors.brandOnPrimary}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// Figma: "Banner Pengingat Kelengkapan" in "Home · Pengguna Baru" (977:1163) — KAN-59.
export default function OnboardingReminderBanner({ completeness, onPressAction }) {
  const components = completeness?.components || {};
  const missingItems = completeness?.missing_items || [];
  const blockingItem = missingItems.find((item) => item.is_blocking);

  const activeHoursDone = Boolean(components.active_hours?.is_complete);
  const coursesDone = Boolean(components.courses?.is_complete);
  const routinesDone = Boolean(components.routines?.is_complete);

  const missingCount = missingItems.length;
  const title = !activeHoursDone ? 'Lengkapi Profilmu' : 'Masukkan Jadwalmu';
  const stepMeta =
    missingCount === 1
      ? '1 langkah lagi sebelum mulai'
      : `${missingCount} langkah lagi untuk lengkapi data`;
  const description =
    blockingItem?.message ||
    missingItems[0]?.message ||
    'Tambahkan mata kuliah & jadwal rutinmu dulu supaya fitur tambah tugas dan rekomendasi prioritas bisa terbuka.';
  const ctaLabel = !activeHoursDone
    ? 'Atur Waktu Aktif Sekarang'
    : 'Masukkan Jadwal Sekarang';

  const chips = [
    { key: 'active_hours', label: 'Waktu aktif', done: activeHoursDone },
    { key: 'courses', label: 'Mata kuliah', done: coursesDone },
    { key: 'routines', label: 'Jadwal rutin', done: routinesDone },
  ];

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.iconBadge}>
          <CalendarIcon />
        </View>

        <View style={styles.titleGroup}>
          <Text style={typography.titleCard} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[typography.captionMeta, styles.stepMeta]} numberOfLines={1}>
            {stepMeta}
          </Text>
        </View>

        <View style={styles.statusPill}>
          <Text style={styles.statusPillText}>Belum Lengkap</Text>
        </View>
      </View>

      <Text style={[typography.captionMeta, styles.description]}>{description}</Text>

      <View style={styles.chipsRow}>
        {chips.map((chip) => (
          <View
            key={chip.key}
            style={[styles.chip, chip.done ? styles.chipDone : styles.chipPending]}
          >
            {chip.done ? <CheckIcon /> : <PendingDotIcon />}
            <Text
              style={[
                typography.captionMeta,
                chip.done ? styles.chipDoneText : styles.chipPendingText,
              ]}
            >
              {chip.label}
            </Text>
          </View>
        ))}
      </View>

      <Pressable
        onPress={onPressAction}
        accessibilityRole="button"
        accessibilityLabel={ctaLabel}
        style={({ pressed }) => [styles.ctaButton, pressed && styles.pressed]}
      >
        <Text style={styles.ctaLabel}>{ctaLabel}</Text>
        <ArrowRightIcon />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: colors.courseHoneyBg,
    borderColor: 'rgba(212, 155, 42, 0.45)',
    borderWidth: 1.5,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(212, 155, 42, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleGroup: {
    flex: 1,
    gap: 2,
  },
  stepMeta: {
    color: colors.courseHoneyText,
  },
  statusPill: {
    backgroundColor: 'rgba(212, 155, 42, 0.18)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  statusPillText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    lineHeight: 14,
    color: colors.courseHoneyText,
  },
  description: {
    lineHeight: 17,
    color: colors.inkSecondary,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  chipDone: {
    backgroundColor: colors.courseSageBg,
  },
  chipDoneText: {
    color: colors.courseSageText,
  },
  chipPending: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderHairline,
  },
  chipPendingText: {
    color: colors.inkSecondary,
  },
  ctaButton: {
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  ctaLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.brandOnPrimary,
  },
  pressed: {
    opacity: 0.85,
  },
});
