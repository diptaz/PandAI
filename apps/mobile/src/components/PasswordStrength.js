import { StyleSheet, View } from 'react-native';

import { colors, radius } from '../theme/tokens';

// 0–3: at least 8 chars, mixes letters & numbers, 12+ chars or a symbol.
export function passwordScore(password) {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[a-zA-Z]/.test(password) && /\d/.test(password)) score += 1;
  if (password.length >= 12 || /[^a-zA-Z0-9]/.test(password)) score += 1;
  return score;
}

// Figma: "Progress Segments" (732:1354) — three 10px pill segments.
export default function PasswordStrength({ password }) {
  const score = passwordScore(password);
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`Kekuatan kata sandi ${score} dari 3`}
    >
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.segment, i < score && styles.completed]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4, alignSelf: 'stretch' },
  segment: {
    flex: 1,
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.borderHairline,
  },
  completed: { backgroundColor: colors.brandPrimary },
});
