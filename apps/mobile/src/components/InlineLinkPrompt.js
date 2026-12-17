import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, typography } from '../theme/tokens';

// Figma: "Daftar CTA" — e.g. "Sudah punya akun? Masuk".
export default function InlineLinkPrompt({ prompt, linkLabel, onPress }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.text, { color: colors.inkSecondary }]}>{prompt}</Text>
      <Pressable accessibilityRole="link" hitSlop={10} onPress={onPress}>
        <Text style={[styles.text, { color: colors.brandPrimary }]}>{linkLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  text: typography.labelButton,
});
