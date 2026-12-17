import { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { toHHmm, toMinutes } from '../lib/time';
import { colors, fonts } from '../theme/tokens';

const DAY = 24 * 60;
const STEP = 5; // minutes
const TAU = Math.PI * 2;

// ---- small white/colored glyphs drawn around (0,0), ~12px ----------------
export const DialIcons = {
  moon: ({ color, bg }) => (
    <G>
      <Circle r={6} fill={color} />
      <Circle cx={3} cy={-2.5} r={5} fill={bg} />
    </G>
  ),
  sun: ({ color }) => (
    <G stroke={color} strokeWidth={1.6} strokeLinecap="round">
      <Circle r={3.2} fill={color} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((d) => {
        const a = (d * Math.PI) / 180;
        return (
          <Line key={d} x1={Math.sin(a) * 5} y1={-Math.cos(a) * 5} x2={Math.sin(a) * 7} y2={-Math.cos(a) * 7} />
        );
      })}
    </G>
  ),
  play: ({ color }) => <Path d="M-3.5,-5.5 L5.5,0 L-3.5,5.5 Z" fill={color} strokeLinejoin="round" />,
  check: ({ color }) => (
    <Path d="M-5.5,0.5 L-1.5,4.5 L5.5,-4" stroke={color} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  ),
};

const angleOf = (minutes) => (minutes / DAY) * TAU;
const snap = (minutes) => ((Math.round(minutes / STEP) * STEP) % DAY + DAY) % DAY;

function arcPath(c, r, fromMin, toMin) {
  const a1 = angleOf(fromMin);
  let sweep = angleOf(toMin) - a1;
  if (sweep <= 0) sweep += TAU;
  if (sweep >= TAU - 1e-6) sweep = TAU - 1e-3;
  const a2 = a1 + sweep;
  const p = (a) => [c + r * Math.sin(a), c - r * Math.cos(a)];
  const [x1, y1] = p(a1);
  const [x2, y2] = p(a2);
  return `M ${x1} ${y1} A ${r} ${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${x2} ${y2}`;
}

/**
 * 24-hour circular range picker. Drag either handle around the dial;
 * tap a time in the middle to type it precisely (onPressTime).
 *
 * start / end: "HH:mm" or null (not chosen yet → shown faded at `suggested`).
 * onChange(which, value) fires while dragging; onCommit(which, value) on release.
 * context: another range drawn faintly (e.g. sleep while editing focus).
 */
export default function TimeDial({
  size,
  start,
  end,
  suggested,
  arcColor,
  handleColor,
  trackColor,
  startIcon,
  endIcon,
  startLabel,
  endLabel,
  context,
  contextColor,
  onChange,
  onCommit,
  onPressTime,
  onDragStateChange,
  surface = colors.surfaceCard,
}) {
  const c = size / 2;
  const R = c - 24; // arc radius
  const TRACK = 18;
  const HANDLE = 36;

  const startMin = toMinutes(start ?? suggested.start);
  const endMin = toMinutes(end ?? suggested.end);
  const complete = Boolean(start && end);
  const [dragging, setDragging] = useState(null);

  const pointAt = (min) => {
    const a = angleOf(min);
    return { x: c + R * Math.sin(a), y: c - R * Math.cos(a) };
  };

  // Keep the latest props for the long-lived PanResponders.
  const latest = useRef({});
  latest.current = { startMin, endMin, onChange, onCommit, onDragStateChange, c, R };
  // Drag state lives apart from `latest`, which is replaced on every render.
  const drag = useRef({ origin: null, value: null });

  const makeResponder = (which) =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        const l = latest.current;
        const min = which === 'start' ? l.startMin : l.endMin;
        const a = angleOf(min);
        drag.current = { origin: { x: l.c + l.R * Math.sin(a), y: l.c - l.R * Math.cos(a) }, value: toHHmm(min) };
        setDragging(which);
        l.onDragStateChange?.(true);
        // Picking up a faded handle counts as choosing its time.
        l.onChange?.(which, drag.current.value);
      },
      onPanResponderMove: (_, g) => {
        const l = latest.current;
        const d = drag.current;
        if (!d.origin) return;
        const x = d.origin.x + g.dx - l.c;
        const y = d.origin.y + g.dy - l.c;
        let a = Math.atan2(x, -y);
        if (a < 0) a += TAU;
        const value = toHHmm(snap((a / TAU) * DAY));
        if (value !== d.value) {
          d.value = value;
          l.onChange?.(which, value);
        }
      },
      onPanResponderRelease: () => {
        const l = latest.current;
        setDragging(null);
        l.onDragStateChange?.(false);
        l.onCommit?.(which, drag.current.value);
        drag.current.origin = null;
      },
      onPanResponderTerminate: () => {
        const l = latest.current;
        setDragging(null);
        l.onDragStateChange?.(false);
        l.onCommit?.(which, drag.current.value);
        drag.current.origin = null;
      },
    });

  const startResponder = useMemo(() => makeResponder('start'), []); // eslint-disable-line react-hooks/exhaustive-deps
  const endResponder = useMemo(() => makeResponder('end'), []); // eslint-disable-line react-hooks/exhaustive-deps

  const ticks = [];
  for (let q = 0; q < 96; q += 1) {
    const min = q * 15;
    const hour = q % 4 === 0;
    const major = q % 12 === 0; // every 3 hours
    const a = angleOf(min);
    const r1 = R - TRACK / 2 - 6;
    const r2 = r1 - (major ? 8 : hour ? 5 : 2.5);
    ticks.push(
      <Line
        key={q}
        x1={c + r1 * Math.sin(a)}
        y1={c - r1 * Math.cos(a)}
        x2={c + r2 * Math.sin(a)}
        y2={c - r2 * Math.cos(a)}
        stroke={major ? colors.inkSecondary : colors.borderHairline}
        strokeWidth={major ? 2 : hour ? 1.5 : 1}
        strokeLinecap="round"
      />,
    );
  }
  const labels = [0, 3, 6, 9, 12, 15, 18, 21].map((h) => {
    const a = angleOf(h * 60);
    const r = R - TRACK / 2 - 26;
    return (
      <SvgText
        key={h}
        x={c + r * Math.sin(a)}
        y={c - r * Math.cos(a) + 4}
        fontSize={11}
        fontFamily={fonts.jakartaSemiBold}
        fill={colors.inkSecondary}
        textAnchor="middle"
      >
        {h}
      </SvgText>
    );
  });

  const StartIcon = DialIcons[startIcon];
  const EndIcon = DialIcons[endIcon];

  const handle = (which, min, Icon, responder, chosen) => {
    const { x, y } = pointAt(min);
    const active = dragging === which;
    return (
      <View
        key={which}
        {...responder.panHandlers}
        accessibilityRole="adjustable"
        accessibilityLabel={`${which === 'start' ? startLabel : endLabel}, ${chosen ? toHHmm(min) : 'belum diatur'}`}
        style={[
          styles.handleHit,
          { left: x - 24, top: y - 24 },
          // Web: keep the browser from scrolling while dragging.
          { touchAction: 'none', cursor: active ? 'grabbing' : 'grab' },
        ]}
      >
        <View
          style={[
            styles.handle,
            {
              width: HANDLE,
              height: HANDLE,
              borderRadius: HANDLE / 2,
              backgroundColor: handleColor,
              opacity: chosen ? 1 : 0.55,
              transform: [{ scale: active ? 1.15 : 1 }],
            },
          ]}
        >
          <Svg width={20} height={20} viewBox="-10 -10 20 20">
            <Icon color={colors.brandOnPrimary} bg={handleColor} />
          </Svg>
        </View>
      </View>
    );
  };

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {/* track */}
        <Circle cx={c} cy={c} r={R} stroke={trackColor} strokeWidth={TRACK} fill="none" />
        {/* the other range, for reference */}
        {context ? (
          <Path
            d={arcPath(c, R, toMinutes(context.start), toMinutes(context.end))}
            stroke={contextColor}
            strokeWidth={5}
            strokeLinecap="round"
            fill="none"
          />
        ) : null}
        {/* selected range */}
        <Path
          d={arcPath(c, R, startMin, endMin)}
          stroke={arcColor}
          strokeWidth={TRACK}
          strokeLinecap="round"
          opacity={complete ? 1 : 0.45}
          fill="none"
        />
        {ticks}
        {labels}
      </Svg>

      {/* Center readout */}
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.center]}>
        <CenterRow
          label={startLabel}
          value={start}
          icon={StartIcon}
          color={handleColor}
          surface={surface}
          onPress={() => onPressTime?.('start')}
        />
        <View style={styles.divider} />
        <CenterRow
          label={endLabel}
          value={end}
          icon={EndIcon}
          color={handleColor}
          surface={surface}
          onPress={() => onPressTime?.('end')}
        />
      </View>

      {handle('start', startMin, StartIcon, startResponder, Boolean(start))}
      {handle('end', endMin, EndIcon, endResponder, Boolean(end))}
    </View>
  );
}

function CenterRow({ label, value, icon: Icon, color, surface, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value ?? 'belum diatur'}. Ketuk untuk memilih jam`}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Svg width={20} height={20} viewBox="-10 -10 20 20">
        <Icon color={color} bg={surface} />
      </Svg>
      <View>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={[styles.rowTime, !value && styles.rowTimeEmpty]}>{value ?? '--:--'}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 116 },
  rowLabel: { fontFamily: fonts.jakartaRegular, fontSize: 11, lineHeight: 14, color: colors.inkSecondary },
  rowTime: { fontFamily: fonts.jakartaBold, fontSize: 22, lineHeight: 28, color: colors.inkPrimary },
  rowTimeEmpty: { color: colors.inkPlaceholder },
  divider: { width: 64, height: 1, backgroundColor: colors.borderHairline },
  handleHit: {
    position: 'absolute',
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.surfaceCard,
    shadowColor: '#202a25',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});
