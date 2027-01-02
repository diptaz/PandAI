import { Animated, StyleSheet, View } from 'react-native';

import Part from './Part';

const a = {
  telinga: require('../../../assets/images/splash/telinga.svg'),
  tangan: require('../../../assets/images/splash/tangan.svg'),
  kaki: require('../../../assets/images/splash/kaki.svg'),
  badanKepala: require('../../../assets/images/splash/badan-kepala.svg'),
  garisHitamBadan: require('../../../assets/images/splash/garis-hitam-badan.svg'),
  syal: require('../../../assets/images/splash/syal.svg'),
  blushes: require('../../../assets/images/splash/blushes.svg'),
  areaMata: require('../../../assets/images/splash/area-mata.svg'),
  bolaMata: require('../../../assets/images/splash/bola-mata.svg'),
  hidungMulut: require('../../../assets/images/splash/hidung-mulut.svg'),
  // Figma "Mata" variant "Berkedip" (533:4968): eye patch with a white chevron.
  mataKedip: require('../../../assets/images/splash/mata-kedip.svg'),
  mataKedipKanan: require('../../../assets/images/splash/mata-kedip-kanan.svg'),
};

const BALL = 25.476;
// "Berkedip" eyes are 34.246px in the component, scaled ×3.1846 in the splash.
const WINK = 109.057;

const styles = StyleSheet.create({
  ball: { position: 'absolute', top: 41.79, width: BALL, height: BALL },
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
});

export const JIPAN_SPLASH_WIDTH = 494.398;
export const JIPAN_SPLASH_HEIGHT = 585.717;
const CX = JIPAN_SPLASH_WIDTH / 2;
// Overlap (px) of the black body band past the white body on each side.
// Must stay < 4.4 so the scarf (which is 4.47px wider per side) hides it.
const BAND_BLEED = 2;

// Large Jipan from the splash frames (Figma 777:7440). Coordinates are
// relative to the top-left of the "Jipan" group.
// `eyeScale` (Animated, 1 → 0) closes the white eyeballs and `winkOpacity`
// (Animated, 0 → 1) shows the "> <" wink eyes (Splash 3 - Blink). The black
// eye patches never move.
export default function JipanSplash({ style, eyeScale = 1, winkOpacity = 0 }) {
  return (
    <View
      pointerEvents="none"
      style={[{ width: JIPAN_SPLASH_WIDTH, height: JIPAN_SPLASH_HEIGHT }, style]}
    >
      <Part source={a.telinga} w={355.866} h={114.644} cx={CX} y={0} />
      <Part source={a.tangan} w={575.705} h={162.175} cx={CX} y={258.43} />
      <Part source={a.kaki} w={318.455} h={181.52} cx={CX} y={404.2} />
      <Part source={a.badanKepala} w={358.262} h={496.79} cx={CX} y={20.62} />
      {/* Lebarkan sedikit melewati tepi badan supaya tidak muncul garis
          tipis (seam anti-aliasing putih) di antara garis hitam dan tangan.
          Kelebihannya tertutup tangan & syal, jadi bentuknya tidak berubah. */}
      <Part source={a.garisHitamBadan} w={358.262 + BAND_BLEED * 2} h={97.334} cx={CX} y={259.6} />
      <Part source={a.syal} w={367.208} h={142.959} cx={CX} y={240.75} />

      {/* Wajah */}
      <View style={{ position: 'absolute', left: CX - 146.033, top: 68.11, width: 292.065, height: 186.183 }}>
        <Part source={a.blushes} w={292.065} h={44.584} x={0} y={88.9} />
        {/* Mata. Saat berkedip (Figma "Splash 3 - Blink", Mata = Berkedip)
            area mata hitam tetap diam; hanya bola mata putih yang menutup
            lalu berganti jadi "> <". */}
        <View style={{ position: 'absolute', left: 16.28, top: 0, width: 259.513, height: 109.057 }}>
          <Part source={a.areaMata} w={70.954} h={83.275} x={19.05} y={12.89} transform={[{ rotate: '45deg' }]} />
          <Part
            source={a.areaMata}
            w={70.954}
            h={83.275}
            x={169.52}
            y={12.89}
            transform={[{ rotate: '-45deg' }, { scaleX: -1 }]}
          />
          <Animated.View style={[styles.ball, { left: 52.21, transform: [{ scaleY: eyeScale }] }]}>
            <Part source={a.bolaMata} w={BALL} h={BALL} x={0} y={0} />
          </Animated.View>
          <Animated.View style={[styles.ball, { left: 181.82, transform: [{ scaleY: eyeScale }] }]}>
            <Part source={a.bolaMata} w={BALL} h={BALL} x={0} y={0} transform={[{ scaleX: -1 }]} />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[styles.fill, { opacity: winkOpacity }]}>
            <Part source={a.mataKedip} w={WINK} h={WINK} x={0} y={0} />
            <Part source={a.mataKedipKanan} w={WINK} h={WINK} x={259.513 - WINK} y={0} transform={[{ scaleX: -1 }]} />
          </Animated.View>
        </View>
        <Part source={a.hidungMulut} w={165.599} h={124.549} x={63.23} y={61.63} />
      </View>
    </View>
  );
}
