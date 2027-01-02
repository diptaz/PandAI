import { Image } from 'expo-image';
import { Animated } from 'react-native';

// Pre-rendered PNG (@3x) of the "JIPAN Bounce" component (Figma 777:11574).
// It used to be composed from ~13 SVG layers, which loaded visibly late on
// device. The arms overflow the 210px component box, so the image is wider
// than the box and offset to the left by IMAGE_LEFT.
// Default and Variant2 (777:11576) share the same artwork, so one image is
// enough; Variant2 is just the same Jipan JIPAN_BOUNCE_DROP px lower.
const JIPAN_PNG = require('../../../assets/images/jipan-bounce/jipan-bounce.png');
const IMAGE_W = 250;
const IMAGE_H = 280;
const IMAGE_LEFT = -20;

export const JIPAN_BOUNCE_WIDTH = 210;
export const JIPAN_BOUNCE_HEIGHT = 280;
export const JIPAN_BOUNCE_DROP = 15.8;

// `pose` is an Animated value: 0 = Default, 1 = Variant2.
export default function JipanBounce({ style, pose = new Animated.Value(0) }) {
  const translateY = pose.interpolate({ inputRange: [0, 1], outputRange: [0, JIPAN_BOUNCE_DROP] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { width: JIPAN_BOUNCE_WIDTH, height: JIPAN_BOUNCE_HEIGHT, transform: [{ translateY }] },
        style,
      ]}
    >
      <Image
        source={JIPAN_PNG}
        contentFit="contain"
        transition={0}
        style={{ position: 'absolute', left: IMAGE_LEFT, top: 0, width: IMAGE_W, height: IMAGE_H }}
      />
    </Animated.View>
  );
}
