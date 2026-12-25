import { Image } from 'expo-image';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '../../theme/tokens';

const ICONS = {
  clockFocus: require('../../../assets/icons/home/clock-focus.svg'),
  sessionsDone: require('../../../assets/icons/home/sessions-done.svg'),
};

// Figma: "Active Tasks Card" clipboard icon (I777:7713;431:1463).
function ActiveTasksIcon() {
  return (
    <View style={styles.clipboardSlot}>
      <View style={styles.clipboardBoard} />
      <View style={styles.clipboardClip} />
      <View style={[styles.clipboardDot, { top: 14.58 }]} />
      <View style={[styles.clipboardLine, { top: 14.54 }]} />
      <View style={[styles.clipboardDot, { top: 21.07 }]} />
      <View style={[styles.clipboardLine, { top: 21.04 }]} />
    </View>
  );
}

// Figma: "Summary Cards" (777:7700) — 3 equal-width white rounded cards.
export default function SummaryCards({
  activeTasks = 3,
  focusHours = '4.5',
  completedSessions = 2,
  totalSessions = 5,
}) {
  return (
    <View style={styles.row}>
      <View style={styles.card}>
        <ActiveTasksIcon />
        <View style={styles.valueRow}>
          <Text style={typography.headingH2}>{activeTasks}</Text>
        </View>
        <Text style={typography.titleSection} numberOfLines={1}>
          Tugas Aktif
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.clockSlot}>
          <Image
            source={ICONS.clockFocus}
            contentFit="contain"
            transition={0}
            style={styles.clockImg}
          />
        </View>
        <View style={styles.valueRow}>
          <Text style={typography.headingH2}>{focusHours}</Text>
          <Text style={[typography.titleSection, styles.unitText]}>jam</Text>
        </View>
        <Text style={typography.titleSection} numberOfLines={1}>
          Jam Fokus
        </Text>
      </View>

      <View style={styles.card}>
        <Image
          source={ICONS.sessionsDone}
          contentFit="contain"
          transition={0}
          style={styles.slotImg}
        />
        <View style={styles.valueRow}>
          <Text style={typography.headingH2}>
            {completedSessions}/{totalSessions}
          </Text>
        </View>
        <Text style={typography.titleSection} numberOfLines={1}>
          Sesi Selesai
        </Text>
      </View>
    </View>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#202a25',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
  },
  android: {
    elevation: 2,
  },
  default: {
    shadowColor: '#202a25',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
  },
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    width: '100%',
  },
  card: {
    flex: 1,
    height: 140,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    ...cardShadow,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 2,
  },
  unitText: {
    marginBottom: 2,
  },
  slotImg: {
    width: 31.28,
    height: 32,
  },
  clockSlot: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.courseSlateBg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  clockImg: {
    width: 32,
    height: 32,
  },
  clipboardSlot: {
    width: 31.28,
    height: 32,
    position: 'relative',
  },
  clipboardBoard: {
    position: 'absolute',
    left: 1.64,
    top: 3.91,
    width: 28,
    height: 28.09,
    borderRadius: 6,
    backgroundColor: colors.courseHoneyBg,
  },
  clipboardClip: {
    position: 'absolute',
    left: 7.82,
    top: 0,
    width: 15.64,
    height: 9.81,
    borderRadius: 3.15,
    backgroundColor: colors.courseHoneyAccent,
  },
  clipboardDot: {
    position: 'absolute',
    left: 7.82,
    width: 3.15,
    height: 3.15,
    borderRadius: 3.15,
    backgroundColor: colors.courseHoneyAccent,
  },
  clipboardLine: {
    position: 'absolute',
    left: 12.41,
    width: 11.05,
    height: 3.15,
    borderRadius: 3.15,
    backgroundColor: colors.courseHoneyAccent,
  },
});
