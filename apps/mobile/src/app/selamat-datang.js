import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import InlineLinkPrompt from '../components/InlineLinkPrompt';
import JipanBounce, { JIPAN_BOUNCE_WIDTH } from '../components/jipan/JipanBounce';
import PrimaryButton from '../components/PrimaryButton';
import { colors, typography } from '../theme/tokens';

const ART_W = 393;
const ART_H = 369;
// "JIPAN Welcoming": Jipan sits 300px lower (hidden) in the Down state and
// pops up to the Up state.
const JIPAN_DOWN_OFFSET = 340;
const JIPAN_TOP = 52;

const decorations = [
  { src: require('../../assets/images/welcome/cloud-top-left.svg'), left: 38.47, top: 69.0, w: 150.649, h: 97.004 },
  { src: require('../../assets/images/welcome/cloud-upper-right.svg'), left: 218.94, top: 75.05, w: 142.808, h: 101.947 },
  { src: require('../../assets/images/welcome/sparkle-honey-top.svg'), left: 63.0, top: 32.0, w: 26, h: 26 },
  { src: require('../../assets/images/welcome/sparkle-oat-top.svg'), left: 294.99, top: 39.0, w: 22, h: 22 },
  { src: require('../../assets/images/welcome/sparkle-honey-left.svg'), left: 36.98, top: 206.0, w: 28, h: 28 },
  { src: require('../../assets/images/welcome/sparkle-oat-right.svg'), left: 328.0, top: 246.0, w: 24, h: 24 },
];

// Figma: "PandAI · Selamat datang" (777:7454)
export default function SelamatDatang() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const jipanY = useRef(new Animated.Value(JIPAN_DOWN_OFFSET)).current;
  const pose = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Pop up once ("JIPAN Welcoming" Down → Up)...
    const popUp = Animated.spring(jipanY, {
      toValue: 0,
      friction: 7,
      tension: 40,
      delay: 200,
      useNativeDriver: true,
    });
    // ...then idle forever, bouncing between JIPAN Bounce Default ↔ Variant2.
    const idle = Animated.loop(
      Animated.sequence([
        Animated.timing(pose, { toValue: 1, duration: 450, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pose, { toValue: 0, duration: 550, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(400),
      ]),
    );
    const animation = Animated.sequence([popUp, idle]);
    animation.start();
    return () => animation.stop();
  }, [jipanY, pose]);

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      <View style={[styles.hero, { height: 477 - 54 + insets.top }]}>
        <View style={[styles.art, { left: (width - ART_W) / 2, top: insets.top + 50 }]}>
          {decorations.map((d, i) => (
            <Image
              key={i}
              source={d.src}
              style={{ position: 'absolute', left: d.left, top: d.top, width: d.w, height: d.h }}
            />
          ))}
          <Animated.View
            style={{
              position: 'absolute',
              left: (ART_W - JIPAN_BOUNCE_WIDTH) / 2,
              // Figma "Up" is 88.8; raised so the bounce's low pose doesn't
              // touch the bottom edge of the hero.
              top: JIPAN_TOP,
              transform: [{ translateY: jipanY }],
            }}
          >
            <JipanBounce pose={pose} />
          </Animated.View>
        </View>
      </View>

      <View style={[styles.body, { paddingBottom: Math.max(insets.bottom, 20) }]}>
        <View style={styles.message}>
          <Text style={styles.headline}>Atur jadwal kuliah{'\n'}tanpa kewalahan.</Text>
          <Text style={typography.bodyDefault}>
            Prediksi durasi tugas otomatis dan susun slot belajar yang pas dengan ritmemu.
          </Text>
        </View>

        <View style={styles.actions}>
          <PrimaryButton label="Mulai Sekarang" onPress={() => router.push('/daftar')} />
          <InlineLinkPrompt
            prompt="Sudah punya akun?"
            linkLabel="Masuk"
            onPress={() => router.push('/masuk')}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surfaceCanvas },
  hero: {
    overflow: 'hidden',
    backgroundColor: colors.brandPrimary,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  art: { position: 'absolute', width: ART_W, height: ART_H, overflow: 'hidden' },
  body: { flex: 1, paddingTop: 32, paddingHorizontal: 24, gap: 28 },
  message: { gap: 10 },
  headline: { ...typography.displayHero },
  actions: { gap: 16, alignItems: 'center' },
});
