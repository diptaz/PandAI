import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

import { colors, fonts } from '../../theme/tokens';
import JipanSplash, { JIPAN_SPLASH_WIDTH } from '../jipan/JipanSplash';

// Figma frame height; positions below are measured from its bottom/center
// so the layout holds on taller and shorter phones.
const FRAME_H = 852;
const JIPAN_TOP = 559.14; // "Splash 2 - Pop Up" and later
const JIPAN_HIDDEN_OFFSET = 877.72 - JIPAN_TOP; // "Splash 1 - Init"
const IDENTITY_TOP = 360; // Splash 1–3
const REVEAL_SHIFT = 335 - IDENTITY_TOP; // "Splash 4 - Reveal"

// Animated splash: Init → Pop Up → Blink → Reveal, then calls onFinish.
// Rendered by the root layout on every cold start (not as a route), so it
// also shows when the web preview is reloaded on a deep URL.
export default function AnimatedSplash({ onFinish }) {
  const { width, height } = useWindowDimensions();
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const identityOpacity = useRef(new Animated.Value(0)).current;
  const identityY = useRef(new Animated.Value(0)).current;
  const jipanY = useRef(new Animated.Value(JIPAN_HIDDEN_OFFSET)).current;
  const eyeScale = useRef(new Animated.Value(1)).current;
  const winkOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Only the white eyeballs blink: they close while the "> <" wink eyes
    // fade in over the (static) black eye patches, hold, then reverse.
    const blink = Animated.sequence([
      Animated.parallel([
        Animated.timing(eyeScale, { toValue: 0, duration: 90, useNativeDriver: true }),
        Animated.timing(winkOpacity, { toValue: 1, duration: 90, useNativeDriver: true }),
      ]),
      Animated.delay(350),
      Animated.parallel([
        Animated.timing(winkOpacity, { toValue: 0, duration: 120, useNativeDriver: true }),
        Animated.timing(eyeScale, { toValue: 1, duration: 120, useNativeDriver: true }),
      ]),
    ]);

    const animation = Animated.sequence([
      // 1. Init: wordmark fades in
      Animated.timing(identityOpacity, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      // 2. Pop Up: Jipan springs up from below
      Animated.spring(jipanY, { toValue: 0, friction: 6, tension: 50, useNativeDriver: true }),
      // 3. Blink
      Animated.delay(150),
      blink,
      // 4. Reveal: wordmark settles upward
      Animated.timing(identityY, {
        toValue: REVEAL_SHIFT,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(250),
    ]);

    animation.start(({ finished }) => finished && onFinishRef.current?.());
    return () => animation.stop();
  }, [identityOpacity, identityY, jipanY, eyeScale, winkOpacity]);

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      <Image
        source={require('../../../assets/images/splash/cincin-1.svg')}
        style={[styles.ring, { width: 720, height: 720, left: (width - 720) / 2, top: height - (FRAME_H - 532) }]}
      />
      <Image
        source={require('../../../assets/images/splash/cincin-2.svg')}
        style={[styles.ring, { width: 480, height: 480, left: (width - 480) / 2, top: height - (FRAME_H - 652) }]}
      />

      <Animated.View
        style={[
          styles.identity,
          {
            top: height / 2 - (FRAME_H / 2 - IDENTITY_TOP),
            opacity: identityOpacity,
            transform: [{ translateY: identityY }],
          },
        ]}
      >
        <Animated.Text style={styles.wordmark}>PandAI</Animated.Text>
        <Animated.Text style={styles.tagline}>Teman cerdas atur jadwal kuliahmu</Animated.Text>
      </Animated.View>

      <Animated.View
        style={{
          position: 'absolute',
          left: (width - JIPAN_SPLASH_WIDTH) / 2,
          top: height - (FRAME_H - JIPAN_TOP),
          transform: [{ translateY: jipanY }],
        }}
      >
        <JipanSplash eyeScale={eyeScale} winkOpacity={winkOpacity} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: colors.brandPrimary },
  ring: { position: 'absolute' },
  identity: { position: 'absolute', left: 20, right: 20, alignItems: 'center', gap: 6 },
  wordmark: {
    fontFamily: fonts.fredokaBold,
    fontSize: 46,
    lineHeight: 56,
    letterSpacing: -0.5,
    color: colors.splashWordmark,
    textAlign: 'center',
  },
  tagline: {
    fontFamily: fonts.jakartaMedium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.splashTagline,
    textAlign: 'center',
  },
});
