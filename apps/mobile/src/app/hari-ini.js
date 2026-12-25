import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PrimaryButton from '../components/PrimaryButton';
import BottomNavBar, { BOTTOM_NAV_HEIGHT } from '../components/home/BottomNavBar';
import EmptyPriorityCard from '../components/home/EmptyPriorityCard';
import HomeHeroBackground from '../components/home/HomeHeroBackground';
import OnboardingReminderBanner from '../components/home/OnboardingReminderBanner';
import PriorityTaskCard from '../components/home/PriorityTaskCard';
import SessionProgressCard from '../components/home/SessionProgressCard';
import SummaryCards from '../components/home/SummaryCards';
import { useAuth } from '../context/AuthContext';
import { homeApi } from '../lib/homeApi';
import { colors, radius, spacing, typography } from '../theme/tokens';

const PANPAN_HOME_PNG = require('../../assets/images/home/panpan-home.png');
const DATE_DOT_ICON = require('../../assets/icons/home/date-dot.svg');

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const PALETTE_CYCLE = ['apricot', 'slate', 'honey', 'sage'];
const CATEGORY_CYCLE = ['document', 'code', 'quiz'];

function formatDateID(date) {
  return `${DAYS_ID[date.getDay()]}, ${date.getDate()} ${MONTHS_ID[date.getMonth()]} ${date.getFullYear()}`;
}

function hashIndex(str, length) {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) % length;
  }
  return Math.abs(hash) % length;
}

// Extracts "estimasi X jam" from KAN-29 reason text for the card header pill.
function extractDurationFromReason(reason) {
  if (!reason) return null;
  const match = reason.match(/estimasi\s+([\d.,]+\s*jam)/i);
  return match ? match[1] : null;
}

// Maps KAN-29 TodayTaskItem -> PriorityTaskCard view model.
function mapTodayTask(item, index) {
  const courseName = item.course_name || 'Mata Kuliah';
  const duration = extractDurationFromReason(item.reason);
  const scoreWeight =
    item.priority_score >= 75
      ? 'Prioritas tinggi'
      : item.priority_score >= 45
        ? 'Prioritas sedang'
        : 'Prioritas ringan';

  return {
    id: item.task_id,
    course: courseName,
    palette: PALETTE_CYCLE[hashIndex(courseName, PALETTE_CYCLE.length)],
    category: CATEGORY_CYCLE[index % CATEGORY_CYCLE.length],
    duration,
    title: item.title,
    reason: item.reason,
    weight: scoreWeight,
    priorityScore: item.priority_score,
    completed: false,
  };
}

// Sums estimated hours from today's tasks (fallback 0 when empty/locked).
function computeFocusHours(tasks) {
  let total = 0;
  for (const t of tasks) {
    if (!t.duration) continue;
    const num = parseFloat(t.duration.replace(',', '.'));
    if (Number.isFinite(num)) total += num;
  }
  if (total === 0) return '0';
  return Number.isInteger(total) ? String(total) : total.toFixed(1);
}

// Figma: "Home" (777:7675) + "Home · Pengguna Baru" (977:1163).
// Connected to KAN-58 (GET /users/profile-completeness) and KAN-29 (GET /tasks/today).
export default function HariIni() {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();

  const [completeness, setCompleteness] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);

  const loadHomeData = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');

      try {
        const status = await homeApi.getProfileCompleteness();
        setCompleteness(status);

        if (status.can_access_features) {
          try {
            const today = await homeApi.getTodayTasks();
            const mapped = (today.tasks || []).map(mapTodayTask);
            setTasks(mapped);
          } catch (taskErr) {
            if (taskErr.status === 401) {
              await signOut();
              return;
            }
            if (taskErr.status === 403) {
              setTasks([]);
            } else {
              throw taskErr;
            }
          }
        } else {
          setTasks([]);
        }
      } catch (err) {
        if (err.status === 401) {
          await signOut();
          return;
        }
        setError(err.message || 'Gagal memuat data beranda. Tarik ke bawah untuk coba lagi.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [signOut],
  );

  useEffect(() => {
    loadHomeData();
  }, [loadHomeData]);

  const todayLabel = useMemo(() => formatDateID(new Date()), []);
  const displayName = user?.name?.trim() || 'Teman';

  const isLocked = completeness ? !completeness.can_access_features : false;
  const showReminderBanner = Boolean(completeness && !completeness.is_profile_complete);

  const activeTaskCount = useMemo(
    () => tasks.filter((t) => !t.completed).length,
    [tasks],
  );
  const completedTaskCount = tasks.length - activeTaskCount;
  const totalSessions = isLocked ? 0 : tasks.length;
  const completedSessions = isLocked ? 0 : completedTaskCount;
  const focusHours = isLocked ? '0' : computeFocusHours(tasks);

  const toggleTask = (id) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
    );
  };

  const showLockedAlert = () => {
    const blocking = completeness?.missing_items?.find((m) => m.is_blocking);
    Alert.alert(
      'Fitur Masih Terkunci',
      blocking?.message ||
        'Lengkapi minimal 1 mata kuliah beserta tingkat pemahaman (1-5) untuk membuka fitur ini.',
    );
  };

  const handleReminderCta = () => {
    const activeHoursDone = completeness?.components?.active_hours?.is_complete;
    if (!activeHoursDone) {
      router.push('/atur-waktu-aktif');
      return;
    }
    Alert.alert(
      'Lengkapi Jadwal & Mata Kuliah',
      'Halaman input mata kuliah dan jadwal rutin (US-3 / US-4) sedang disiapkan. Setelah diisi, fitur tugas akan terbuka otomatis.',
    );
  };

  const handleComingSoon = (feature) => {
    Alert.alert(feature, 'Halaman ini akan segera hadir.');
  };

  const handleSelectTab = (tab) => {
    if (tab === 'beranda') return;
    if (tab === 'profil') {
      setProfileOpen(true);
      return;
    }
    if (tab === 'ringkasan' && isLocked) {
      showLockedAlert();
      return;
    }
    const labels = {
      jadwal: 'Jadwal',
      ringkasan: 'Ringkasan',
    };
    handleComingSoon(labels[tab] || 'Fitur');
  };

  const handlePressCreate = () => {
    if (isLocked) {
      showLockedAlert();
      return;
    }
    handleComingSoon('Tambah Tugas');
  };

  const subtitleText = isLocked
    ? 'Yuk masukkan jadwalmu dulu, biar PanPan bisa atur tugasmu'
    : activeTaskCount > 0
      ? `${activeTaskCount} tugas prioritas hari ini, cicil pelan-pelan ya`
      : 'Semua tugas prioritas hari ini sudah beres!';

  const topPad = Math.max(insets.top, 20) + 10;
  const heroBgHeight = 352 + topPad;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: topPad,
            paddingBottom: BOTTOM_NAV_HEIGHT + Math.max(insets.bottom, 16) + 20,
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadHomeData({ isRefresh: true })}
            tintColor={colors.brandOnPrimary}
          />
        }
      >
        <HomeHeroBackground height={heroBgHeight} />

        {/* Header: Date row + Greeting */}
        <View style={styles.header}>
          <View style={styles.dateRow}>
            <Image
              source={DATE_DOT_ICON}
              contentFit="contain"
              transition={0}
              style={styles.dateDot}
            />
            <Text style={[typography.captionMeta, styles.onPrimary]}>
              {todayLabel}
            </Text>
          </View>

          <View style={styles.greeting}>
            <Text
              style={[typography.displayHero, styles.onPrimary]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              Halo, {displayName}!
            </Text>
            <Text style={[typography.captionMeta, styles.onPrimary, styles.subtitle]}>
              {subtitleText}
            </Text>
          </View>
        </View>

        {/* Summary Cards + PanPan PNG peeking behind the 3rd card */}
        <View style={styles.summaryWrapper}>
          <Image
            source={PANPAN_HOME_PNG}
            contentFit="contain"
            transition={0}
            style={styles.panpan}
            accessibilityLabel="Maskot PanPan"
          />
          <View style={styles.summaryCardsLayer}>
            <SummaryCards
              activeTasks={isLocked ? 0 : activeTaskCount}
              focusHours={focusHours}
              completedSessions={completedSessions}
              totalSessions={totalSessions}
            />
          </View>
        </View>

        {/* Error banner with retry */}
        {error ? (
          <View style={styles.errorCard}>
            <Text style={[typography.captionMeta, styles.errorText]}>{error}</Text>
            <Pressable
              onPress={() => loadHomeData()}
              style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
            >
              <Text style={styles.retryText}>Coba Lagi</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Loading state vs Reminder Banner (KAN-59) / Session Progress Card */}
        {loading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator color={colors.brandPrimary} />
            <Text style={typography.captionMeta}>Memuat data beranda...</Text>
          </View>
        ) : (
          <>
            {showReminderBanner ? (
              <OnboardingReminderBanner
                completeness={completeness}
                onPressAction={handleReminderCta}
              />
            ) : (
              <SessionProgressCard
                completed={completedSessions}
                total={Math.max(totalSessions, 1)}
                onPressReview={() => handleComingSoon('Isi Review')}
              />
            )}

            {/* Prioritas Hari Ini */}
            <View style={styles.priorityHeader}>
              <Text style={typography.headingH2}>Prioritas Hari Ini</Text>
              <Pressable
                onPress={
                  isLocked ? showLockedAlert : () => handleComingSoon('Semua Tugas')
                }
                accessibilityRole="button"
                accessibilityLabel="Selengkapnya"
                style={({ pressed }) => [
                  styles.selengkapnyaBtn,
                  isLocked && styles.selengkapnyaLocked,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={typography.titleSection}>Selengkapnya</Text>
              </Pressable>
            </View>

            <View style={styles.taskList}>
              {isLocked ? (
                <EmptyPriorityCard locked />
              ) : tasks.length === 0 ? (
                <EmptyPriorityCard locked={false} />
              ) : (
                tasks.map((task) => (
                  <PriorityTaskCard key={task.id} task={task} onToggle={toggleTask} />
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>

      <BottomNavBar
        activeTab="beranda"
        locked={isLocked}
        onSelectTab={handleSelectTab}
        onPressCreate={handlePressCreate}
      />

      {/* Quick Profile / Account sheet */}
      <Modal
        visible={profileOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setProfileOpen(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={typography.headingH2}>{displayName}</Text>
            {user?.email ? (
              <Text style={typography.bodyDefault}>{user.email}</Text>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => {
                  setProfileOpen(false);
                  router.push('/atur-waktu-aktif');
                }}
                style={({ pressed }) => [
                  styles.secondaryModalBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[typography.labelButton, styles.secondaryModalText]}>
                  Atur Waktu Aktif
                </Text>
              </Pressable>
              <PrimaryButton
                label="Keluar"
                onPress={async () => {
                  setProfileOpen(false);
                  await signOut();
                }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surfaceCanvas,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  header: {
    gap: spacing.lg,
    width: '100%',
    zIndex: 2,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    height: 16,
  },
  dateDot: {
    width: 8,
    height: 8,
  },
  greeting: {
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    width: '100%',
  },
  subtitle: {
    maxWidth: 175,
  },
  onPrimary: {
    color: colors.brandOnPrimary,
  },
  summaryWrapper: {
    position: 'relative',
    width: '100%',
  },
  panpan: {
    position: 'absolute',
    right: -10,
    top: -55,
    width: 119,
    height: 120,
    zIndex: 1,
  },
  summaryCardsLayer: {
    zIndex: 2,
  },
  loadingCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  errorCard: {
    backgroundColor: '#fdecec',
    borderColor: '#f5c2c0',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  errorText: {
    color: colors.danger,
    flex: 1,
  },
  retryBtn: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  retryText: {
    ...typography.captionMeta,
    color: colors.danger,
  },
  priorityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    width: '100%',
  },
  selengkapnyaBtn: {
    borderWidth: 2,
    borderColor: colors.borderHairline,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selengkapnyaLocked: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.72,
  },
  taskList: {
    gap: 10,
    paddingVertical: spacing.sm,
    width: '100%',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(32, 42, 37, 0.45)',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  modalCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.xs,
  },
  modalActions: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  secondaryModalBtn: {
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryModalText: {
    color: colors.inkPrimary,
  },
});
