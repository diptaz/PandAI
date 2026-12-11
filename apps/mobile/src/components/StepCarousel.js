import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, View } from 'react-native';

// Shows one child at a time and slides horizontally between them.
// Swiping left/right calls onIndexChange; buttons live in the children.
export default function StepCarousel({ index, onIndexChange, swipeEnabled = true, children }) {
  const pages = Array.isArray(children) ? children : [children];
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const last = pages.length - 1;

  useEffect(() => {
    Animated.timing(x, {
      toValue: -index * width,
      duration: 340,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [index, width, x]);

  const latest = useRef({ index, onIndexChange, last, swipeEnabled });
  latest.current = { index, onIndexChange, last, swipeEnabled };

  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          latest.current.swipeEnabled && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_, g) => {
          const { index: i, onIndexChange: change, last: max } = latest.current;
          if (g.dx < -40 && i < max) change(i + 1);
          else if (g.dx > 40 && i > 0) change(i - 1);
        },
      }),
    [],
  );

  return (
    <View
      style={styles.viewport}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      {...swipe.panHandlers}
    >
      <Animated.View style={[styles.track, { width: width * pages.length, transform: [{ translateX: x }] }]}>
        {pages.map((page, i) => (
          <View
            key={i}
            style={{ width }}
            accessibilityElementsHidden={i !== index}
            importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}
          >
            {page}
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: { overflow: 'hidden' },
  track: { flexDirection: 'row', alignItems: 'stretch' },
});
