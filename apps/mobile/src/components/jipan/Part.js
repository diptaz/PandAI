import { Image } from 'expo-image';

// One absolutely positioned layer of the Jipan mascot, placed by its
// top-left corner (x, y) or its center (cx, cy), in Figma pixels.
export default function Part({ source, w, h, x, y, cx, cy, transform }) {
  const left = x ?? cx - w / 2;
  const top = y ?? cy - h / 2;
  return (
    <Image
      source={source}
      contentFit="fill"
      style={{ position: 'absolute', left, top, width: w, height: h, transform }}
    />
  );
}
