import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PrimaryButton from '../components/PrimaryButton';
import { useAuth } from '../context/AuthContext';
import { colors, spacing, typography } from '../theme/tokens';

// Temporary homepage: proves login/register worked. The real "Hari Ini"
// screen (Figma "Home", 777:7675) belongs to another story.
export default function HariIni() {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom, 20) + 4 }]}>
      <StatusBar style="dark" />
      <View style={styles.center}>
        <Text style={typography.displayHero}>Homepage</Text>
        <Text style={typography.bodyDefault}>
          Berhasil masuk{user?.name ? ` sebagai ${user.name}` : ''}.
        </Text>
      </View>
      <PrimaryButton label="Keluar" onPress={signOut} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20, backgroundColor: colors.surfaceCanvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
});
