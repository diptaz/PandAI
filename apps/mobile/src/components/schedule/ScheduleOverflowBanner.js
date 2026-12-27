import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts, radius, spacing, typography } from '../../theme/tokens';

function WarningIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3.5L21 19.5H3L12 3.5Z"
        stroke="#B44C1E"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <Path d="M12 9.5V14" stroke="#B44C1E" strokeWidth="2" strokeLinecap="round" />
      <Path d="M12 17H12.01" stroke="#B44C1E" strokeWidth="2.4" strokeLinecap="round" />
    </Svg>
  );
}

// KAN-32: Peringatan jadwal tidak muat (menampilkan `warnings[]` dari POST /schedules/generate).
export default function ScheduleOverflowBanner({ warnings = [], onDismiss, onAdjustHours }) {
  if (!warnings.length) return null;

  return (
    <View accessibilityRole="alert" style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <WarningIcon />
        </View>
        <View style={styles.titleWrap}>
          <Text style={styles.title}>Jadwal Tidak Muat</Text>
          <Text style={styles.subtitle}>
            {warnings.length} peringatan dari penjadwalan otomatis
          </Text>
        </View>
        {onDismiss ? (
          <Pressable
            onPress={onDismiss}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Tutup peringatan"
            style={styles.closeBtn}
          >
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.list}>
        {warnings.map((msg, idx) => (
          <View key={idx} style={styles.itemRow}>
            <View style={styles.bullet} />
            <Text style={styles.itemText}>{msg}</Text>
          </View>
        ))}
      </View>

      <View style={styles.footer}>
        <Text style={styles.hint}>
          Perluas jam fokus atau geser deadline agar semua tugas muat.
        </Text>
        {onAdjustHours ? (
          <Pressable
            onPress={onAdjustHours}
            style={({ pressed }) => [styles.actionPill, pressed && styles.pressed]}
          >
            <Text style={styles.actionText}>Atur Jam Fokus</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: '#fbece2',
    borderWidth: 1.5,
    borderColor: '#d97742',
    borderRadius: radius.md,
    padding: 14,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: 'rgba(217, 119, 66, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: { flex: 1, gap: 1 },
  title: {
    fontFamily: fonts.jakartaBold,
    fontSize: 14,
    lineHeight: 19,
    color: '#6d3717',
  },
  subtitle: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 11,
    lineHeight: 15,
    color: '#8f4c24',
  },
  closeBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 20,
    lineHeight: 22,
    color: '#6d3717',
  },
  list: { gap: 6 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#d97742',
    marginTop: 6,
  },
  itemText: {
    flex: 1,
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    lineHeight: 17,
    color: '#5c2d13',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(217, 119, 66, 0.25)',
  },
  hint: {
    ...typography.captionMeta,
    flex: 1,
    fontSize: 11,
    color: '#7c3f1d',
  },
  actionPill: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: '#d97742',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  actionText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 11,
    color: '#6d3717',
  },
  pressed: { opacity: 0.72 },
});
