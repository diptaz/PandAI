import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors, radius, spacing, typography } from '../../theme/tokens';

function LockIcon({ size = 24, color = colors.brandPrimary }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="5" y="11" width="14" height="10" rx="2.5" stroke={color} strokeWidth="2" />
      <Path
        d="M8 11V7.5C8 5.29086 9.79086 3.5 12 3.5C14.2091 3.5 16 5.29086 16 7.5V11"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <Circle cx="12" cy="16" r="1.4" fill={color} />
    </Svg>
  );
}

function SparkleCheckIcon() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={colors.brandPrimary} strokeWidth="2" />
      <Path
        d="M8.5 12.5L10.8 14.8L15.5 9.5"
        stroke={colors.brandPrimary}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// Figma: "Empty State · Fitur Terkunci" in "Home · Pengguna Baru" (977:1163).
export default function EmptyPriorityCard({ locked = true }) {
  return (
    <View style={[styles.card, locked && styles.cardDashed]}>
      <View style={styles.iconCircle}>
        {locked ? <LockIcon size={24} color={colors.brandPrimary} /> : <SparkleCheckIcon />}
      </View>

      <Text style={[typography.headingH2, styles.centerText]}>
        {locked ? 'Belum Ada Tugas Prioritas' : 'Belum Ada Tugas Hari Ini'}
      </Text>

      <Text style={[typography.captionMeta, styles.description]}>
        {locked
          ? 'Masukkan mata kuliah & jadwal rutinmu terlebih dahulu untuk membuka fitur tambah tugas dan menyusun prioritas harianmu.'
          : 'Semua tugasmu sudah beres atau belum ada yang ditambahkan. Ketuk tombol + di bawah untuk menambah tugas baru.'}
      </Text>

      {locked ? (
        <View style={styles.lockedPill}>
          <LockIcon size={13} color={colors.inkSecondary} />
          <Text style={typography.captionMeta}>Tambah tugas masih terkunci</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.borderHairline,
    paddingHorizontal: spacing.lg,
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  cardDashed: {
    borderStyle: 'dashed',
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 275,
  },
  lockedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceCanvas,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
});
