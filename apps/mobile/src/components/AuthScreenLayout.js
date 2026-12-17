import { StatusBar } from 'expo-status-bar';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing, typography } from '../theme/tokens';
import BackButton from './BackButton';

// Shared shell for "Masuk" (777:7877) and "Daftar" (777:7898):
// back button, title group, content, and a footer pinned to the bottom.
export default function AuthScreenLayout({ title, subtitle, children, footer }) {
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="dark" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          // Figma: 59px from the top of a 54px status bar.
          { paddingTop: insets.top + 5, paddingBottom: Math.max(insets.bottom, 20) + 14 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <BackButton />
        <View style={styles.titleGroup}>
          <Text style={typography.displayHero}>{title}</Text>
          <Text style={typography.captionMeta}>{subtitle}</Text>
        </View>
        {children}
        <View style={styles.footer}>{footer}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.surfaceCanvas },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    gap: spacing.xl,
  },
  titleGroup: { gap: spacing.sm },
  footer: { marginTop: 'auto', paddingTop: spacing.xl },
});
