import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors, radius, spacing, typography } from '../../theme/tokens';

// Figma: "Progress" (777:7728) — deep brand green card with radial highlight
// from the bottom-left, segmented session bar, remaining badge, and review link.
export default function SessionProgressCard({
  completed = 2,
  total = 5,
  onPressReview,
}) {
  const remaining = Math.max(total - completed, 0);

  return (
    <View style={styles.card}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 353 119">
          <Defs>
            <RadialGradient id="progressGrad" cx="18%" cy="115%" rx="85%" ry="125%">
              <Stop offset="0.10" stopColor="#4bb684" stopOpacity="1" />
              <Stop offset="0.40" stopColor="#3d9169" stopOpacity="1" />
              <Stop offset="0.72" stopColor="#2f6b4f" stopOpacity="1" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="353" height="119" fill="url(#progressGrad)" />
        </Svg>
      </View>

      <View style={styles.content}>
        <View style={styles.headerRow}>
          <Text style={[typography.titleCard, styles.onPrimary]}>
            Progres Sesi Hari ini
          </Text>
          <Text style={[typography.captionMeta, styles.onPrimary]}>
            {completed}/{total} Sesi
          </Text>
        </View>

        <View style={styles.segments}>
          {Array.from({ length: total }).map((_, idx) => {
            const isDone = idx < completed;
            return (
              <View
                key={idx}
                style={[styles.segment, isDone ? styles.segmentDone : styles.segmentPending]}
              />
            );
          })}
        </View>
      </View>

      <View style={styles.footerRow}>
        <View style={styles.remainingPill}>
          <Text style={[typography.captionMeta, styles.onPrimary]}>
            {remaining > 0 ? `Sisa ${remaining} sesi` : 'Semua sesi selesai'}
          </Text>
        </View>

        <Pressable
          onPress={onPressReview}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Isi review"
          style={({ pressed }) => [styles.reviewLink, pressed && styles.pressed]}
        >
          <Text style={[typography.captionMeta, styles.onPrimary]}>Isi review</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.lg,
    overflow: 'hidden',
    backgroundColor: colors.brandPrimary,
  },
  content: {
    gap: spacing.md,
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  onPrimary: {
    color: colors.brandOnPrimary,
  },
  segments: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    width: '100%',
  },
  segment: {
    flex: 1,
    height: 10,
    borderRadius: radius.pill,
  },
  segmentDone: {
    backgroundColor: colors.courseSlateBg,
  },
  segmentPending: {
    backgroundColor: 'rgba(229, 240, 234, 0.24)',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  remainingPill: {
    backgroundColor: 'rgba(229, 240, 234, 0.16)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  reviewLink: {
    borderBottomWidth: 1,
    borderBottomColor: colors.brandOnPrimary,
    paddingBottom: 1,
  },
  pressed: {
    opacity: 0.72,
  },
});
