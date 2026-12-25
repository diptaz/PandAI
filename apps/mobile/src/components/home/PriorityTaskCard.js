import { Image } from 'expo-image';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '../../theme/tokens';

const CATEGORY_ICONS = {
  document: require('../../../assets/icons/home/cat-document.svg'),
  code: require('../../../assets/icons/home/cat-code.svg'),
  quiz: require('../../../assets/icons/home/cat-quiz.svg'),
};

const CHECK_ICONS = {
  unchecked: require('../../../assets/icons/home/check-default.svg'),
  checked: require('../../../assets/icons/home/check-checked.svg'),
};

const PALETTES = {
  apricot: { bg: colors.courseApricotBg, text: colors.courseApricotText },
  slate: { bg: colors.courseSlateBg, text: colors.courseSlateText },
  honey: { bg: colors.courseHoneyBg, text: colors.courseHoneyText },
  sage: { bg: colors.courseSageBg, text: colors.courseSageText },
};

// Figma: "Notification Bar/Card Matkul" (481:375) + "Check" (481:342 / 481:344).
// Displays priority reason from KAN-29 (`task.reason`) for KAN-30.
export default function PriorityTaskCard({ task, onToggle }) {
  const palette = PALETTES[task.palette] || PALETTES.apricot;
  const categoryIcon = CATEGORY_ICONS[task.category] || CATEGORY_ICONS.document;

  return (
    <View style={[styles.card, task.completed && styles.cardCompleted]}>
      <View style={styles.leftContent}>
        <Image
          source={categoryIcon}
          contentFit="contain"
          transition={0}
          style={styles.categoryIcon}
        />

        <View style={styles.details}>
          <View style={styles.courseHeader}>
            <View style={[styles.coursePill, { backgroundColor: palette.bg }]}>
              <Text
                style={[typography.titleSection, { color: palette.text }]}
                numberOfLines={1}
              >
                {task.course}
              </Text>
            </View>
            {task.duration ? (
              <>
                <Text style={typography.captionMeta}>•</Text>
                <Text style={typography.captionMeta} numberOfLines={1}>
                  {task.duration}
                </Text>
              </>
            ) : null}
          </View>

          <Text
            style={[typography.titleCard, task.completed && styles.titleCompleted]}
            numberOfLines={2}
          >
            {task.title}
          </Text>

          {task.reason ? (
            <Text style={typography.captionMeta} numberOfLines={2}>
              {task.reason}
            </Text>
          ) : (
            <View style={styles.metaRow}>
              <Text style={typography.captionMeta} numberOfLines={1}>
                {task.deadline}
              </Text>
              {task.weight ? (
                <>
                  <Text style={typography.captionMeta}>•</Text>
                  <Text style={[typography.captionMeta, styles.weightText]} numberOfLines={1}>
                    {task.weight}
                  </Text>
                </>
              ) : null}
            </View>
          )}
        </View>
      </View>

      <Pressable
        onPress={() => onToggle?.(task.id)}
        hitSlop={12}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: Boolean(task.completed) }}
        accessibilityLabel={`Tandai ${task.title} ${task.completed ? 'belum selesai' : 'selesai'}`}
        style={({ pressed }) => [styles.checkButton, pressed && styles.pressed]}
      >
        <Image
          source={task.completed ? CHECK_ICONS.checked : CHECK_ICONS.unchecked}
          contentFit="contain"
          transition={0}
          style={styles.checkIcon}
        />
      </Pressable>
    </View>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#202a25',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
  },
  android: {
    elevation: 1,
  },
  default: {
    shadowColor: '#202a25',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
  },
});

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    ...cardShadow,
  },
  cardCompleted: {
    opacity: 0.72,
  },
  leftContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  categoryIcon: {
    width: 36,
    height: 36,
  },
  details: {
    flex: 1,
    gap: spacing.sm,
  },
  courseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  coursePill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  titleCompleted: {
    textDecorationLine: 'line-through',
    color: colors.inkSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  weightText: {
    flexShrink: 1,
  },
  checkButton: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkIcon: {
    width: 24,
    height: 24,
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.94 }],
  },
});
