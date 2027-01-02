import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import DatePickerSheet from '../components/DatePickerSheet';
import ScheduleOverflowBanner from '../components/schedule/ScheduleOverflowBanner';
import { useAuth } from '../context/AuthContext';
import { scheduleApi } from '../lib/scheduleApi';
import { colors, fonts, radius, spacing, typography } from '../theme/tokens';

const ICONS = {
  homeInactive: require('../../assets/icons/schedule/nav-home-inactive.svg'),
  schedOutlineWhite: require('../../assets/icons/schedule/nav-schedule-outline-white.svg'),
  schedInnerWhite: require('../../assets/icons/schedule/nav-schedule-inner-white.svg'),
  summary: require('../../assets/icons/schedule/nav-summary.svg'),
  profile: require('../../assets/icons/schedule/nav-profile.svg'),
  create: require('../../assets/icons/schedule/nav-create.svg'),
  chevronDown: require('../../assets/icons/schedule/chevron-down.svg'),
  lock: require('../../assets/icons/schedule/lock.svg'),
  bamboo: require('../../assets/icons/schedule/bamboo.svg'),
  dragDots: require('../../assets/icons/schedule/drag-dots.svg'),
};

const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const START_HOUR = 6;
const END_HOUR = 22;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);
const HOUR_HEIGHT = 84; // Matches Figma's 84px/hour scale (1.5h = 126px, 2h = 168px)
const BOTTOM_NAV_HEIGHT = 108;

function toYyyyMmDd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function buildWeekAround(anchor) {
  const base = startOfDay(anchor);
  const sunday = new Date(base);
  sunday.setDate(base.getDate() - base.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + i);
    return d;
  });
}

function formatDotTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '00.00';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}.${mm}`;
}

function computeBlockLayout(startIso, endIso) {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const startMin = s.getHours() * 60 + s.getMinutes();
  const endMin = e.getHours() * 60 + e.getMinutes();
  const clampedStart = Math.max(START_HOUR * 60, startMin);
  const clampedEnd = Math.min((END_HOUR + 1) * 60, Math.max(clampedStart + 30, endMin));
  const top = ((clampedStart - START_HOUR * 60) / 60) * HOUR_HEIGHT + 10;
  const height = Math.max(((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT - 4, 68);
  return { top, height };
}

// Figma: "Jadwal" (777:7767) — KAN-32: Tampilan jadwal & peringatan jadwal tidak muat.
// Connected to GET /schedules and POST /schedules/generate (KAN-31).
export default function Jadwal() {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();

  const today = useMemo(() => startOfDay(new Date()), []);
  const [selectedDate, setSelectedDate] = useState(today);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [schedules, setSchedules] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [acceptedIds, setAcceptedIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const weekDays = useMemo(() => buildWeekAround(selectedDate), [selectedDate]);
  const selectedKey = toYyyyMmDd(selectedDate);
  const monthYearLabel = `${SHORT_MONTHS[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`;

  const loadSchedules = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');

      try {
        const res = await scheduleApi.list({
          startDate: selectedKey,
          endDate: selectedKey,
        });
        setSchedules(res.schedules || []);
      } catch (err) {
        if (err.status === 401) {
          await signOut();
          return;
        }
        setError(err.message || 'Gagal memuat jadwal.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedKey, signOut],
  );

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  const handleGenerate = async () => {
    if (selectedDate.getTime() < today.getTime()) {
      Alert.alert('Tanggal di Masa Lalu', 'Penjadwalan otomatis hanya bisa dijalankan mulai hari ini.');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const res = await scheduleApi.generate({
        targetDate: selectedKey,
        autoFillStudy: true,
      });
      setWarnings(Array.isArray(res.warnings) ? res.warnings : []);
      if (Array.isArray(res.schedule) && res.schedule.length > 0) {
        setSchedules(res.schedule);
      } else {
        await loadSchedules();
      }
    } catch (err) {
      if (err.status === 401) {
        await signOut();
        return;
      }
      if (err.status === 403) {
        Alert.alert(
          'Profil Belum Lengkap',
          err.message || 'Lengkapi minimal 1 mata kuliah sebelum menyusun jadwal otomatis.',
        );
      } else {
        setError(err.message || 'Gagal menyusun jadwal otomatis.');
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleAcceptSuggestion = (id) => {
    setAcceptedIds((prev) => new Set(prev).add(id));
  };

  const timelineHeight = HOURS.length * HOUR_HEIGHT + 24;
  const bottomPad = Math.max(insets.bottom, 16) + 8;

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      {/* Curved White Header */}
      <View style={[styles.headerCard, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
        <View style={styles.headerTopRow}>
          <View style={styles.titleGroup}>
            <Text style={styles.headerTitle}>Jadwal Hari Ini</Text>
            <Text style={typography.captionMeta}>Penjadwalan cerdas otomatis</Text>
          </View>

          <Pressable
            onPress={() => setCalendarOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Pilih tanggal dari kalender"
            style={({ pressed }) => [styles.monthBtn, pressed && styles.pressed]}
          >
            <Text style={styles.monthBtnText}>{monthYearLabel}</Text>
            <Image
              source={ICONS.chevronDown}
              style={styles.icon16}
              contentFit="contain"
              transition={0}
            />
          </Pressable>
        </View>

        {/* 7-Day Date Selector */}
        <View style={styles.dateRow}>
          {weekDays.map((day) => {
            const key = toYyyyMmDd(day);
            const isSelected = key === selectedKey;
            const isPast = day.getTime() < today.getTime();

            return (
              <Pressable
                key={key}
                onPress={() => setSelectedDate(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={[
                  styles.dayTile,
                  isPast && !isSelected && styles.dayTilePast,
                  isSelected && styles.dayTileSelected,
                ]}
              >
                <Text style={[styles.dayName, isSelected && styles.dayTextSelected]}>
                  {SHORT_DAYS[day.getDay()]}
                </Text>
                <Text style={[styles.dayNum, isSelected && styles.dayTextSelected]}>
                  {day.getDate()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Auto-schedule trigger row */}
        <View style={styles.generateRow}>
          <Pressable
            onPress={handleGenerate}
            disabled={generating}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.generateBtn,
              generating && styles.generateBtnDisabled,
              pressed && styles.pressed,
            ]}
          >
            {generating ? (
              <ActivityIndicator size="small" color={colors.brandOnPrimary} />
            ) : (
              <Image
                source={ICONS.bamboo}
                style={styles.icon14}
                contentFit="contain"
                transition={0}
              />
            )}
            <Text style={styles.generateBtnText}>
              {generating ? 'Menyusun jadwal...' : 'Susun Jadwal Otomatis'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Scrollable Warning Banner + Hourly Timeline */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: BOTTOM_NAV_HEIGHT + bottomPad + 20 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadSchedules({ isRefresh: true })}
            tintColor={colors.brandPrimary}
          />
        }
      >
        {/* KAN-32: Peringatan jadwal tidak muat */}
        <ScheduleOverflowBanner
          warnings={warnings}
          onDismiss={() => setWarnings([])}
          onAdjustHours={() => router.push('/atur-waktu-aktif')}
        />

        {error ? (
          <View style={styles.errorCard}>
            <Text style={[typography.captionMeta, styles.errorText]}>{error}</Text>
            <Pressable onPress={() => loadSchedules()} style={styles.retryBtn}>
              <Text style={styles.retryText}>Coba Lagi</Text>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={colors.brandPrimary} />
            <Text style={typography.captionMeta}>Memuat jadwal...</Text>
          </View>
        ) : (
          <View style={[styles.timeline, { height: timelineHeight }]}>
            {/* Hour rows */}
            {HOURS.map((h) => (
              <View key={h} style={styles.hourRow}>
                <Text style={styles.hourLabel}>{`${String(h).padStart(2, '0')}:00`}</Text>
                <View style={styles.dashedLine} />
              </View>
            ))}

            {/* Schedule block cards */}
            {schedules.map((item) => {
              const { top, height } = computeBlockLayout(item.start_time, item.end_time);
              const isClass = item.type === 'class';
              const isRecommended = Boolean(item.recommended) && !acceptedIds.has(item.schedule_id);
              const timeRange = `${formatDotTime(item.start_time)}–${formatDotTime(item.end_time)}`;

              return (
                <View
                  key={item.schedule_id}
                  style={[
                    styles.block,
                    { top, height },
                    isClass
                      ? styles.blockClass
                      : isRecommended
                        ? styles.blockRecommended
                        : styles.blockStudy,
                  ]}
                >
                  <View style={styles.blockHeader}>
                    <View style={styles.blockTextCol}>
                      {isRecommended ? (
                        <View style={styles.recRow}>
                          <Image
                            source={ICONS.bamboo}
                            style={styles.icon14}
                            contentFit="contain"
                            transition={0}
                          />
                          <Text style={styles.recLabel}>Rekomendasi Jipan</Text>
                        </View>
                      ) : null}

                      <Text style={styles.blockTitle} numberOfLines={1}>
                        {item.title}
                      </Text>

                      <Text style={styles.blockMeta} numberOfLines={1}>
                        {isClass ? 'Kuliah' : 'Tugas'} • {timeRange}
                      </Text>
                    </View>

                    {isClass ? (
                      <Image
                        source={ICONS.lock}
                        style={styles.lockIcon}
                        contentFit="contain"
                        transition={0}
                      />
                    ) : !isRecommended ? (
                      <View style={styles.dragWrap}>
                        <Image source={ICONS.dragDots} style={styles.dragIcon} contentFit="contain" transition={0} />
                        <Image source={ICONS.dragDots} style={styles.dragIcon} contentFit="contain" transition={0} />
                      </View>
                    ) : null}
                  </View>

                  {isRecommended && height >= 120 ? (
                    <View style={styles.recActions}>
                      <Pressable
                        onPress={() => handleAcceptSuggestion(item.schedule_id)}
                        style={({ pressed }) => [styles.acceptBtn, pressed && styles.pressed]}
                      >
                        <Text style={styles.acceptBtnText}>Terima</Text>
                      </Pressable>
                      <Pressable
                        onPress={handleGenerate}
                        style={({ pressed }) => [styles.swapBtn, pressed && styles.pressed]}
                      >
                        <Text style={styles.swapBtnText}>Ganti</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Floating Bottom Navigation (Jadwal Active) */}
      <View pointerEvents="box-none" style={[styles.navWrapper, { paddingBottom: bottomPad }]}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 393 108">
            <Defs>
              <LinearGradient id="schedNavFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.surfaceCanvas} stopOpacity="0" />
                <Stop offset="0.72" stopColor={colors.surfaceCanvas} stopOpacity="0.96" />
                <Stop offset="1" stopColor={colors.surfaceCanvas} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="393" height="108" fill="url(#schedNavFade)" />
          </Svg>
        </View>

        <View style={styles.navBarRow}>
          <View style={styles.navPill}>
            <Pressable
              onPress={() => router.replace('/hari-ini')}
              accessibilityRole="tab"
              accessibilityLabel="Beranda"
              style={({ pressed }) => [styles.navTab, pressed && styles.pressed]}
            >
              <Image source={ICONS.homeInactive} style={styles.icon24} contentFit="contain" transition={0} />
            </Pressable>

            <View style={[styles.navTab, styles.navTabActive]}>
              <View style={styles.schedIconWrap}>
                <Image
                  source={ICONS.schedOutlineWhite}
                  style={styles.icon24}
                  contentFit="contain"
                  transition={0}
                />
                <Image
                  source={ICONS.schedInnerWhite}
                  style={styles.schedInner}
                  contentFit="contain"
                  transition={0}
                />
              </View>
            </View>

            <Pressable
              onPress={() => Alert.alert('Ringkasan', 'Halaman Ringkasan Mingguan akan segera hadir.')}
              accessibilityRole="tab"
              accessibilityLabel="Ringkasan"
              style={({ pressed }) => [styles.navTab, pressed && styles.pressed]}
            >
              <Image source={ICONS.summary} style={styles.icon24} contentFit="contain" transition={0} />
            </Pressable>

            <Pressable
              onPress={() => Alert.alert('Profil', 'Halaman Profil akan segera hadir.')}
              accessibilityRole="tab"
              accessibilityLabel="Profil"
              style={({ pressed }) => [styles.navTab, pressed && styles.pressed]}
            >
              <Image source={ICONS.profile} style={styles.icon24} contentFit="contain" transition={0} />
            </Pressable>
          </View>

          <Pressable
            onPress={() => Alert.alert('Tambah Tugas', 'Ketuk dari beranda setelah PR KAN-28 digabungkan.')}
            accessibilityRole="button"
            accessibilityLabel="Tambah tugas"
            style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
          >
            <Image source={ICONS.create} style={styles.fabImg} contentFit="contain" transition={0} />
          </Pressable>
        </View>
      </View>

      <DatePickerSheet
        visible={calendarOpen}
        value={selectedDate}
        title="Pilih Tanggal Jadwal"
        allowPast
        onCancel={() => setCalendarOpen(false)}
        onConfirm={(picked) => {
          setSelectedDate(startOfDay(picked));
          setCalendarOpen(false);
        }}
      />
    </View>
  );
}

const softShadow = Platform.select({
  ios: {
    shadowColor: '#202a25',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
  },
  android: { elevation: 3 },
  default: {
    shadowColor: '#202a25',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
  },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surfaceCanvas },
  headerCard: {
    backgroundColor: colors.surfaceCard,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: 20,
    paddingBottom: 14,
    gap: 14,
    ...softShadow,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleGroup: { gap: 2 },
  headerTitle: {
    fontFamily: fonts.fredokaSemiBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.inkPrimary,
  },
  monthBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  monthBtnText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.courseSageText,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayTile: {
    flex: 1,
    height: 60,
    borderRadius: 12,
    backgroundColor: '#f2efe9',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayTilePast: { opacity: 0.42 },
  dayTileSelected: { backgroundColor: colors.brandPrimary },
  dayName: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.inkSecondary,
  },
  dayNum: {
    fontFamily: 'Fredoka_500Medium',
    fontSize: 18,
    lineHeight: 24,
    color: colors.inkSecondary,
  },
  dayTextSelected: { color: colors.brandOnPrimary },
  generateRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  generateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.brandPrimary,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  generateBtnDisabled: { opacity: 0.7 },
  generateBtnText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.brandOnPrimary,
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 12,
  },
  loadingBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorCard: {
    backgroundColor: '#fdecec',
    borderColor: '#f5c2c0',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  errorText: { color: colors.danger, flex: 1 },
  retryBtn: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  retryText: { ...typography.captionMeta, color: colors.danger },
  timeline: {
    position: 'relative',
    width: '100%',
  },
  hourRow: {
    height: HOUR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  hourLabel: {
    width: 44,
    fontFamily: fonts.jakartaMedium,
    fontSize: 14,
    lineHeight: 20,
    color: '#49534e',
    opacity: 0.8,
    textAlign: 'center',
  },
  dashedLine: {
    flex: 1,
    height: 1,
    marginTop: 10,
    borderBottomWidth: 1,
    borderColor: colors.borderHairline,
    borderStyle: 'dashed',
  },
  block: {
    position: 'absolute',
    left: 60,
    right: 0,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: 'center',
    gap: 12,
  },
  blockClass: {
    backgroundColor: '#efebf8',
    borderColor: '#7c63b8',
  },
  blockRecommended: {
    backgroundColor: colors.courseSageBg,
    borderColor: colors.brandPrimary,
  },
  blockStudy: {
    backgroundColor: '#fbece2',
    borderColor: '#d97742',
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  blockTextCol: { flex: 1, gap: 4 },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  recLabel: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.inkSecondary,
  },
  blockTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.inkPrimary,
  },
  blockMeta: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.inkSecondary,
  },
  lockIcon: { width: 12, height: 14 },
  dragWrap: { flexDirection: 'row', gap: 3, opacity: 0.45 },
  dragIcon: { width: 4, height: 16 },
  recActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  acceptBtn: {
    backgroundColor: colors.brandPrimary,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  acceptBtnText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.brandOnPrimary,
  },
  swapBtn: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  swapBtnText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.inkPrimary,
  },
  navWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 18,
    paddingHorizontal: 20,
  },
  navBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 64,
  },
  navPill: {
    flex: 1,
    height: 64,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...softShadow,
  },
  navTab: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTabActive: { backgroundColor: colors.brandPrimary },
  schedIconWrap: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  schedInner: { position: 'absolute', width: 11.26, height: 11.26 },
  fab: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    ...softShadow,
  },
  fabImg: { width: 64, height: 64 },
  icon14: { width: 14, height: 14 },
  icon16: { width: 16, height: 16 },
  icon24: { width: 24, height: 24 },
  pressed: { opacity: 0.72 },
});
