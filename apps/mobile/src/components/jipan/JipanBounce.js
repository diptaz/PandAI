import { Animated, View } from 'react-native';

import Part from './Part';

const a = {
  telinga: require('../../../assets/images/jipan-bounce/telinga.svg'),
  tangan: require('../../../assets/images/jipan-bounce/tangan.svg'),
  telingaV2: require('../../../assets/images/jipan-bounce/telinga-v2.svg'),
  tanganV2: require('../../../assets/images/jipan-bounce/tangan-v2.svg'),
  kakiKanan: require('../../../assets/images/jipan-bounce/kaki-kanan.svg'),
  badanKepala: require('../../../assets/images/jipan-bounce/badan-kepala.svg'),
  kakiKiri: require('../../../assets/images/jipan-bounce/kaki-kiri.svg'),
  garisHitamBadan: require('../../../assets/images/jipan-bounce/garis-hitam-badan.svg'),
  syal: require('../../../assets/images/jipan-bounce/syal.svg'),
  blushes: require('../../../assets/images/jipan-bounce/blushes.svg'),
  mata: require('../../../assets/images/jipan-bounce/mata.svg'),
  mata1: require('../../../assets/images/jipan-bounce/mata-1.svg'),
  mata2: require('../../../assets/images/jipan-bounce/mata-2.svg'),
  hidungMulut: require('../../../assets/images/jipan-bounce/hidung-mulut.svg'),
};

export const JIPAN_BOUNCE_WIDTH = 210;
export const JIPAN_BOUNCE_HEIGHT = 280;

// Variant2 (777:11576) is the same Jipan 15.8px lower with different ears
// and arms; alternating the two poses makes the bounce.
export const JIPAN_BOUNCE_DROP = 15.8;

const tilt = (rotate, skew) => [{ rotate: `${rotate}deg` }, { skewX: `${skew}deg` }];

// Swap the ear/arm artwork halfway through the pose change.
const showAt = (pose, from) =>
  pose.interpolate({
    inputRange: [0, 0.5, 0.5001, 1],
    outputRange: from === 0 ? [1, 1, 0, 0] : [0, 0, 1, 1],
  });

// Small Jipan from the "JIPAN Bounce" component (Figma 777:11574), 210×280.
// `pose` is an Animated value: 0 = Default, 1 = Variant2.
export default function JipanBounce({ style, pose = new Animated.Value(0) }) {
  const translateY = pose.interpolate({ inputRange: [0, 1], outputRange: [0, JIPAN_BOUNCE_DROP] });
  const layer = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 };

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { width: JIPAN_BOUNCE_WIDTH, height: JIPAN_BOUNCE_HEIGHT, transform: [{ translateY }] },
        style,
      ]}
    >
      <Animated.View style={[layer, { opacity: showAt(pose, 0) }]}>
        <Part source={a.telinga} w={154.072} h={50.452} cx={109.03} cy={26.32} transform={tilt(0.79, 0.79)} />
      </Animated.View>
      <Animated.View style={[layer, { opacity: showAt(pose, 1) }]}>
        <Part source={a.telingaV2} w={154.072} h={50.452} cx={109.03} cy={26.32} transform={tilt(0.79, 0.79)} />
      </Animated.View>
      <Animated.View style={[layer, { opacity: showAt(pose, 0) }]}>
        <Part source={a.tangan} w={244.827} h={69.681} cx={105.33} cy={122.63} transform={tilt(0.78, 0.78)} />
      </Animated.View>
      <Animated.View style={[layer, { opacity: showAt(pose, 1) }]}>
        <Part source={a.tanganV2} w={244.827} h={69.681} cx={105.33} cy={122.63} transform={tilt(0.78, 0.78)} />
      </Animated.View>
      <Part source={a.kakiKanan} w={50.003} h={78.724} cx={131.98} cy={223.52} transform={tilt(2.31, 0.3)} />
      <Part source={a.badanKepala} w={155.961} h={215.362} cx={108.82} cy={118.31} transform={tilt(0.31, 0.31)} />
      <Part source={a.kakiKiri} w={48.53} h={74.456} cx={83.02} cy={202.59} transform={tilt(0.31, 0.31)} />
      <Part source={a.garisHitamBadan} w={155.741} h={46.065} cx={108.78} cy={133.35} transform={tilt(0.31, 0.31)} />
      <Part source={a.syal} w={156.737} h={60.473} cx={109.23} cy={137.9} transform={tilt(0.31, 0.31)} />

      {/* Wajah */}
      <View
        style={{
          position: 'absolute',
          left: 108.92 - 127.016 / 2,
          top: 71.45 - 80.493 / 2,
          width: 127.016,
          height: 80.493,
          transform: tilt(0.31, 0.31),
        }}
      >
        <Part source={a.blushes} w={126.907} h={19.372} x={0} y={38.63} />
        <Part source={a.mata} w={47.387} h={47.387} x={7.07} y={0} />
        <Part source={a.mata1} w={47.387} h={47.387} x={72.45} y={0} transform={[{ scaleX: -1 }]} />
        <Part source={a.mata2} w={47.387} h={47.387} x={72.45} y={0} transform={[{ rotate: '180deg' }, { scaleY: -1 }]} />
        <Part source={a.hidungMulut} w={71.955} h={54.118} x={27.48} y={26.78} />
      </View>
    </Animated.View>
  );
}
