import { Image } from 'expo-image';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { colors, radius, spacing } from '../../theme/tokens';

const NAV_ICONS = {
  homeActive: require('../../../assets/icons/home/nav-home-active.svg'),
  scheduleOutline: require('../../../assets/icons/home/nav-schedule-outline.svg'),
  scheduleInner: require('../../../assets/icons/home/nav-schedule-inner.svg'),
  summary: require('../../../assets/icons/home/nav-summary.svg'),
  profile: require('../../../assets/icons/home/nav-profile.svg'),
  create: require('../../../assets/icons/home/nav-create.svg'),
};

export const BOTTOM_NAV_HEIGHT = 108;

function FabLockIcon() {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
      <Rect x="5" y="11" width="14" height="10" rx="2.5" stroke={colors.inkSecondary} strokeWidth="2.4" />
      <Path
        d="M8 11V7.5C8 5.29086 9.79086 3.5 12 3.5C14.2091 3.5 16 5.29086 16 7.5V11"
        stroke={colors.inkSecondary}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </Svg>
  );
}

// Figma: "Navigasi tetap" (777:7757) & locked state in "Home · Pengguna Baru" (977:1163).
export default function BottomNavBar({
  activeTab = 'beranda',
  locked = false,
  onSelectTab,
  onPressCreate,
}) {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 16) + 8;

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { paddingBottom: bottomPad }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 393 108">
          <Defs>
            <LinearGradient id="navFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.surfaceCanvas} stopOpacity="0" />
              <Stop offset="0.72" stopColor={colors.surfaceCanvas} stopOpacity="0.96" />
              <Stop offset="1" stopColor={colors.surfaceCanvas} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="393" height="108" fill="url(#navFade)" />
        </Svg>
      </View>

      <View style={styles.barRow}>
        <View style={styles.pill}>
          <Pressable
            onPress={() => onSelectTab?.('beranda')}
            accessibilityRole="tab"
            accessibilityLabel="Beranda"
            accessibilityState={{ selected: activeTab === 'beranda' }}
            style={({ pressed }) => [
              styles.tabItem,
              activeTab === 'beranda' && styles.tabItemActive,
              pressed && styles.pressed,
            ]}
          >
            <Image
              source={NAV_ICONS.homeActive}
              contentFit="contain"
              transition={0}
              style={styles.icon24}
            />
          </Pressable>

          <Pressable
            onPress={() => onSelectTab?.('jadwal')}
            accessibilityRole="tab"
            accessibilityLabel="Jadwal"
            accessibilityState={{ selected: activeTab === 'jadwal' }}
            style={({ pressed }) => [styles.tabItem, pressed && styles.pressed]}
          >
            <View style={styles.scheduleIconWrap}>
              <Image
                source={NAV_ICONS.scheduleOutline}
                contentFit="contain"
                transition={0}
                style={styles.icon24}
              />
              <Image
                source={NAV_ICONS.scheduleInner}
                contentFit="contain"
                transition={0}
                style={styles.scheduleInner}
              />
            </View>
          </Pressable>

          <Pressable
            onPress={() => onSelectTab?.('ringkasan')}
            accessibilityRole="tab"
            accessibilityLabel={locked ? 'Ringkasan terkunci' : 'Ringkasan'}
            accessibilityState={{ selected: activeTab === 'ringkasan', disabled: locked }}
            style={({ pressed }) => [
              styles.tabItem,
              locked && styles.lockedTab,
              pressed && styles.pressed,
            ]}
          >
            <Image
              source={NAV_ICONS.summary}
              contentFit="contain"
              transition={0}
              style={styles.icon24}
            />
          </Pressable>

          <Pressable
            onPress={() => onSelectTab?.('profil')}
            accessibilityRole="tab"
            accessibilityLabel="Profil"
            accessibilityState={{ selected: activeTab === 'profil' }}
            style={({ pressed }) => [styles.tabItem, pressed && styles.pressed]}
          >
            <Image
              source={NAV_ICONS.profile}
              contentFit="contain"
              transition={0}
              style={styles.icon24}
            />
          </Pressable>
        </View>

        <View style={styles.fabWrap}>
          <Pressable
            onPress={onPressCreate}
            accessibilityRole="button"
            accessibilityLabel={locked ? 'Tambah tugas terkunci' : 'Tambah tugas'}
            style={({ pressed }) => [
              styles.fab,
              locked && styles.fabLocked,
              pressed && styles.fabPressed,
            ]}
          >
            <Image
              source={NAV_ICONS.create}
              contentFit="contain"
              transition={0}
              style={styles.fabImg}
            />
          </Pressable>

          {locked ? (
            <View pointerEvents="none" style={styles.fabLockBadge}>
              <FabLockIcon />
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const floatShadow = Platform.select({
  ios: {
    shadowColor: '#202a25',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  },
  android: {
    elevation: 5,
  },
  default: {
    shadowColor: '#202a25',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  },
});

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 18,
    paddingHorizontal: spacing.lg,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 64,
    width: '100%',
  },
  pill: {
    flex: 1,
    height: 64,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...floatShadow,
  },
  tabItem: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabItemActive: {
    backgroundColor: colors.brandPrimary,
  },
  lockedTab: {
    opacity: 0.35,
  },
  icon24: {
    width: 24,
    height: 24,
  },
  scheduleIconWrap: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scheduleInner: {
    position: 'absolute',
    width: 11.26,
    height: 11.26,
  },
  fabWrap: {
    position: 'relative',
    width: 64,
    height: 64,
  },
  fab: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    ...floatShadow,
  },
  fabLocked: {
    opacity: 0.45,
  },
  fabImg: {
    width: 64,
    height: 64,
  },
  fabLockBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1.5,
    borderColor: colors.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  fabPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.96 }],
  },
});
