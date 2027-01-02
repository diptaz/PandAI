import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, radius, spacing, typography } from '../theme/tokens';
import PrimaryButton from './PrimaryButton';

const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, m) => String(m).padStart(2, '0'));

const ITEM_HEIGHT = 48;
const VISIBLE_ITEMS = 5;
const WHEEL_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;
const PAD_VERTICAL = ITEM_HEIGHT * Math.floor(VISIBLE_ITEMS / 2);

function clampIndex(index, length) {
  return Math.max(0, Math.min(length - 1, index));
}

// Vertical scroll wheel column (alarm-style) with snap-to-item and tap-to-select.
function WheelColumn({ items, selectedIndex, initialIndex, visible, accent, label, onSelectIndex }) {
  const scrollRef = useRef(null);
  const draggingRef = useRef(false);

  // Sync scroll position only when the sheet opens with an initial value.
  useEffect(() => {
    if (!visible) return;
    const id = setTimeout(() => {
      scrollRef.current?.scrollTo({
        y: initialIndex * ITEM_HEIGHT,
        animated: false,
      });
    }, 40);
    return () => clearTimeout(id);
  }, [visible, initialIndex]);

  const commitOffset = useCallback(
    (offsetY) => {
      const idx = clampIndex(Math.round(offsetY / ITEM_HEIGHT), items.length);
      if (idx !== selectedIndex) {
        onSelectIndex(idx);
      }
    },
    [items.length, onSelectIndex, selectedIndex],
  );

  const handleScroll = useCallback(
    (e) => {
      if (!draggingRef.current) return;
      const idx = clampIndex(
        Math.round(e.nativeEvent.contentOffset.y / ITEM_HEIGHT),
        items.length,
      );
      if (idx !== selectedIndex) {
        onSelectIndex(idx);
      }
    },
    [items.length, onSelectIndex, selectedIndex],
  );

  const handlePressItem = (idx) => {
    onSelectIndex(idx);
    scrollRef.current?.scrollTo({
      y: idx * ITEM_HEIGHT,
      animated: true,
    });
  };

  return (
    <View style={styles.column}>
      <Text style={styles.columnLabel}>{label}</Text>
      <View style={styles.wheelBox}>
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM_HEIGHT}
          decelerationRate="fast"
          nestedScrollEnabled
          bounces={false}
          scrollEventThrottle={16}
          contentContainerStyle={styles.wheelContent}
          onScrollBeginDrag={() => {
            draggingRef.current = true;
          }}
          onScroll={handleScroll}
          onScrollEndDrag={(e) => {
            draggingRef.current = false;
            commitOffset(e.nativeEvent.contentOffset.y);
          }}
          onMomentumScrollEnd={(e) => {
            draggingRef.current = false;
            commitOffset(e.nativeEvent.contentOffset.y);
          }}
        >
          {items.map((item, idx) => {
            const distance = Math.abs(idx - selectedIndex);
            const isSelected = distance === 0;
            const textStyle = isSelected
              ? [styles.itemSelected, accent && { color: accent }]
              : distance === 1
                ? styles.itemNear
                : styles.itemFar;

            return (
              <Pressable
                key={item}
                onPress={() => handlePressItem(idx)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${label} ${item}`}
                style={styles.wheelItem}
              >
                <Text style={textStyle}>{item}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

// Bottom sheet for picking an "HH:mm" time with an alarm-style vertical scroll
// wheel (00-23 hours, 00-59 minutes). Works identically in Expo Go, Android, iOS, and Web.
export default function TimePickerSheet({ visible, title, value, accent, onCancel, onConfirm }) {
  const insets = useSafeAreaInsets();
  const [hourIndex, setHourIndex] = useState(0);
  const [minuteIndex, setMinuteIndex] = useState(0);
  const [initialHour, setInitialHour] = useState(0);
  const [initialMinute, setInitialMinute] = useState(0);

  useEffect(() => {
    if (!visible || !value) return;
    const [h, m] = value.split(':');
    const hIdx = clampIndex(Number(h) || 0, HOURS.length);
    const mIdx = clampIndex(Number(m) || 0, MINUTES.length);
    setHourIndex(hIdx);
    setMinuteIndex(mIdx);
    setInitialHour(hIdx);
    setInitialMinute(mIdx);
  }, [visible, value]);

  const hour = HOURS[hourIndex];
  const minute = MINUTES[minuteIndex];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel="Tutup" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Text style={[styles.preview, accent && { color: accent }]}>
            {hour}:{minute}
          </Text>
        </View>

        <View style={styles.pickerContainer}>
          {/* Centered selection highlight bar across both wheels */}
          <View pointerEvents="none" style={styles.highlightBand} />

          <WheelColumn
            items={HOURS}
            selectedIndex={hourIndex}
            initialIndex={initialHour}
            visible={visible}
            accent={accent}
            label="Jam"
            onSelectIndex={setHourIndex}
          />

          <View style={styles.colonWrap}>
            <Text style={[styles.colon, accent && { color: accent }]}>:</Text>
          </View>

          <WheelColumn
            items={MINUTES}
            selectedIndex={minuteIndex}
            initialIndex={initialMinute}
            visible={visible}
            accent={accent}
            label="Menit"
            onSelectIndex={setMinuteIndex}
          />
        </View>

        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancel}>
            <Text style={[typography.labelButton, { color: colors.inkSecondary }]}>Batal</Text>
          </Pressable>
          <PrimaryButton
            label="Pilih"
            style={styles.confirm}
            onPress={() => onConfirm(`${hour}:${minute}`)}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(32, 42, 37, 0.4)' },
  sheet: {
    paddingTop: 20,
    paddingHorizontal: 20,
    gap: spacing.sm,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.surfaceCanvas,
  },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { fontFamily: fonts.jakartaBold, fontSize: 15, lineHeight: 21, color: colors.inkPrimary },
  preview: { fontFamily: fonts.jakartaBold, fontSize: 20, lineHeight: 26, color: colors.brandPrimary },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    marginTop: -8,
    marginBottom: spacing.sm,
    borderRadius: 2,
    backgroundColor: colors.borderHairline,
  },
  pickerContainer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xs,
  },
  highlightBand: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    // 16px container padding + 24px label+gap + 2*ITEM_HEIGHT
    top: spacing.md + 24 + PAD_VERTICAL,
    height: ITEM_HEIGHT,
    borderRadius: 14,
    backgroundColor: colors.surfaceCanvas,
    borderWidth: 1,
    borderColor: colors.borderHairline,
  },
  column: {
    flex: 1,
    alignItems: 'center',
  },
  columnLabel: {
    ...typography.captionMeta,
    height: 16,
    marginBottom: spacing.sm,
  },
  wheelBox: {
    height: WHEEL_HEIGHT,
    width: '100%',
    overflow: 'hidden',
  },
  wheelContent: {
    paddingVertical: PAD_VERTICAL,
  },
  wheelItem: {
    height: ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemSelected: {
    fontFamily: fonts.fredokaSemiBold,
    fontSize: 26,
    lineHeight: 32,
    color: colors.brandPrimary,
  },
  itemNear: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.inkSecondary,
    opacity: 0.65,
  },
  itemFar: {
    fontFamily: fonts.jakartaMedium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.inkPlaceholder,
    opacity: 0.35,
  },
  colonWrap: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 24,
  },
  colon: {
    fontFamily: fonts.fredokaSemiBold,
    fontSize: 26,
    lineHeight: 32,
    color: colors.brandPrimary,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md },
  cancel: { height: 52, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  confirm: { flex: 1 },
});
