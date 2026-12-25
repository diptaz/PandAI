import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '../../theme/tokens';

// Figma: "Gradient Box" (777:7676) + blurred "Background Shape" (777:7677).
// Uses an SVG radial gradient (warm yellow glow behind PanPan fading to deep
// brand green on the top-left) with a vertical fade into surfaceCanvas at the
// bottom so it renders consistently across iOS, Android, and Web.
export default function HomeHeroBackground({ height = 402 }) {
  return (
    <View pointerEvents="none" style={[styles.container, { height }]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 393 402">
        <Defs>
          <RadialGradient
            id="heroGlow"
            cx="76%"
            cy="52%"
            rx="82%"
            ry="74%"
            fx="76%"
            fy="52%"
          >
            <Stop offset="0.05" stopColor="#edea90" stopOpacity="1" />
            <Stop offset="0.20" stopColor="#afc58d" stopOpacity="1" />
            <Stop offset="0.38" stopColor="#70a18a" stopOpacity="1" />
            <Stop offset="0.66" stopColor="#5a8471" stopOpacity="1" />
            <Stop offset="0.94" stopColor="#32664e" stopOpacity="1" />
          </RadialGradient>
          <LinearGradient id="heroBottomFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.surfaceCanvas} stopOpacity="0" />
            <Stop offset="0.58" stopColor={colors.surfaceCanvas} stopOpacity="0" />
            <Stop offset="0.78" stopColor={colors.surfaceCanvas} stopOpacity="0.58" />
            <Stop offset="0.92" stopColor={colors.surfaceCanvas} stopOpacity="0.94" />
            <Stop offset="1" stopColor={colors.surfaceCanvas} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="393" height="402" fill="url(#heroGlow)" />
        <Rect x="0" y="0" width="393" height="402" fill="url(#heroBottomFade)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
