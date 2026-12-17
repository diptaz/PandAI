import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '../theme/tokens';

// Figma: "Kembali · area sentuh" (732:1481) — 48px touch area, 44px circle.
export default function BackButton({ fallbackHref = '/selamat-datang' }) {
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(fallbackHref));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Kembali"
      onPress={goBack}
      style={styles.touchArea}
    >
      {({ pressed }) => (
        <View style={[styles.circle, pressed && { opacity: 0.7 }]}>
          <Image source={require('../../assets/icons/kembali.svg')} style={styles.icon} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touchArea: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderHairline,
  },
  icon: { width: 24, height: 24 },
});
