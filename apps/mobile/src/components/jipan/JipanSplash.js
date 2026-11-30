import { Animated, View } from 'react-native';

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
};

export const JIPAN_SPLASH_WIDTH = 494.398;
export const JIPAN_SPLASH_HEIGHT = 585.717;
const CX = JIPAN_SPLASH_WIDTH / 2;

// Large Jipan from the splash frames (Figma 777:7440). Coordinates are
// relative to the top-left of the "Jipan" group.
// `eyeScale` is an Animated value used for the blink (Splash 3 - Blink).
export default function JipanSplash({ style, eyeScale = 1 }) {
  return (
    <View
      pointerEvents="none"
      style={[{ width: JIPAN_SPLASH_WIDTH, height: JIPAN_SPLASH_HEIGHT }, style]}
    >
      <Part source={a.telinga} w={355.866} h={114.644} cx={CX} y={0} />
      <Part source={a.tangan} w={575.705} h={162.175} cx={CX} y={258.43} />
      <Part source={a.kaki} w={318.455} h={181.52} cx={CX} y={404.2} />
      <Part source={a.badanKepala} w={358.262} h={496.79} cx={CX} y={20.62} />
      <Part source={a.garisHitamBadan} w={358.262} h={97.334} cx={CX} y={259.6} />
      <Part source={a.syal} w={367.208} h={142.959} cx={CX} y={240.75} />

      {/* Wajah */}
      <View style={{ position: 'absolute', left: CX - 146.033, top: 68.11, width: 292.065, height: 186.183 }}>
        <Part source={a.blushes} w={292.065} h={44.584} x={0} y={88.9} />
        <Animated.View
          style={{
            position: 'absolute',
            left: 16.28,
            top: 0,
            width: 259.513,
            height: 109.057,
            transform: [{ scaleY: eyeScale }],
          }}
        >
          <Part source={a.areaMata} w={70.954} h={83.275} x={19.05} y={12.89} transform={[{ rotate: '45deg' }]} />
          <Part source={a.bolaMata} w={25.476} h={25.476} x={52.21} y={41.79} />
          <Part
            source={a.areaMata}
            w={70.954}
            h={83.275}
            x={169.52}
            y={12.89}
            transform={[{ rotate: '-45deg' }, { scaleX: -1 }]}
          />
          <Part source={a.bolaMata} w={25.476} h={25.476} x={181.82} y={41.79} transform={[{ scaleX: -1 }]} />
        </Animated.View>
        <Part source={a.hidungMulut} w={165.599} h={124.549} x={63.23} y={61.63} />
      </View>
    </View>
  );
}
