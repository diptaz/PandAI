import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackButton from '../components/BackButton';
import PrimaryButton from '../components/PrimaryButton';
import { useAuth } from '../context/AuthContext';
import { tasksApi } from '../lib/tasksApi';
import { colors, fonts, radius, spacing, typography } from '../theme/tokens';

const ICONS = {
  clockSage: require('../../assets/icons/task/clock-sage.svg'),
  spark: require('../../assets/icons/task/spark.svg'),
  calendar: require('../../assets/icons/task/calendar.svg'),
};

const TYPE_LABELS = {
  laporan: 'Laporan',
  coding: 'Coding',
  soal_latihan: 'Latihan Soal',
  presentasi: 'Presentasi',
  belajar: 'Belajar',
};

const TYPE_UNITS = {
  laporan: 'halaman',
  coding: 'fitur',
  soal_latihan: 'soal',
  presentasi: 'slide',
  belajar: 'bab',
};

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

function formatDeadlineFull(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${DAYS_ID[d.getDay()]}, ${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()} • ${hh}:${mm}`;
}

// KAN-28: Detail Tugas & Tampilan Estimasi Durasi ML (GET /tasks/:task_id).
export default function DetailTugas() {
  const insets = useSafeAreaInsets();
  const { taskId } = useLocalSearchParams();
  const { signOut } = useAuth();

  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const loadDetail = useCallback(async () => {
    if (!taskId) {
      setError('ID tugas tidak ditemukan.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await tasksApi.detail(String(taskId));
      setTask(res.task);
    } catch (err) {
      if (err.status === 401) {
        await signOut();
        return;
      }
      setError(err.message || 'Gagal memuat detail tugas.');
    } finally {
      setLoading(false);
    }
  }, [signOut, taskId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleDelete = () => {
    Alert.alert('Hapus Tugas', 'Yakin ingin menghapus tugas ini beserta jadwal terkait?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await tasksApi.remove(String(taskId));
            router.replace('/hari-ini');
          } catch (err) {
            if (err.status === 401) {
              await signOut();
              return;
            }
            Alert.alert('Gagal', err.message || 'Tidak dapat menghapus tugas.');
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  };

  const hasEstimate = task && task.estimated_duration_hours != null;
  const range = task?.duration_range_hours;
  const factors = task?.influencing_factors || [];

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
        <BackButton />
        <Text style={styles.headerTitle}>Detail Tugas</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.centerCard}>
            <ActivityIndicator color={colors.brandPrimary} />
            <Text style={typography.captionMeta}>Menghitung estimasi durasi...</Text>
          </View>
        ) : error ? (
          <View style={styles.centerCard}>
            <Text style={[typography.bodyDefault, { color: colors.danger, textAlign: 'center' }]}>
              {error}
            </Text>
            <PrimaryButton label="Coba Lagi" onPress={loadDetail} />
          </View>
        ) : task ? (
          <>
            {/* Ringkasan Tugas */}
            <View style={styles.card}>
              <View style={styles.badgeRow}>
                <View style={styles.coursePill}>
                  <Text style={styles.coursePillText}>{task.course_name}</Text>
                </View>
                <View style={styles.statusPill}>
                  <Text style={styles.statusPillText}>{task.completion_status || 'Belum'}</Text>
                </View>
              </View>

              <Text style={styles.taskTitle}>{task.title}</Text>

              <View style={styles.metaList}>
                <View style={styles.metaRow}>
                  <Image source={ICONS.calendar} style={styles.icon16} contentFit="contain" transition={0} />
                  <Text style={typography.captionMeta}>{formatDeadlineFull(task.deadline)}</Text>
                </View>
                <View style={styles.metaChips}>
                  {task.type ? (
                    <View style={styles.metaChip}>
                      <Text style={typography.captionMeta}>
                        {TYPE_LABELS[task.type] || task.type}
                      </Text>
                    </View>
                  ) : null}
                  {task.size ? (
                    <View style={styles.metaChip}>
                      <Text style={typography.captionMeta}>
                        {task.size} {TYPE_UNITS[task.type] || 'unit'}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Kartu Estimasi Durasi ML (Core KAN-28) */}
            <View style={styles.estimateCard}>
              <View style={styles.estimateHeader}>
                <View style={styles.estimateIconBadge}>
                  <Image
                    source={ICONS.clockSage}
                    style={styles.icon20}
                    contentFit="contain"
                    transition={0}
                  />
                </View>
                <View style={styles.estimateTitleWrap}>
                  <Text style={styles.estimateLabel}>Estimasi Durasi Pengerjaan</Text>
                  <Text style={styles.estimateSub}>Prediksi otomatis PandAI</Text>
                </View>
              </View>

              {hasEstimate ? (
                <>
                  <View style={styles.durationHero}>
                    <Text style={styles.durationValue}>{task.estimated_duration_hours} jam</Text>
                    {range ? (
                      <View style={styles.rangePill}>
                        <Text style={styles.rangeText}>
                          Rentang {range.min}–{range.max} jam
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {factors.length > 0 ? (
                    <View style={styles.factorsSection}>
                      <View style={styles.factorsHeader}>
                        <Image
                          source={ICONS.spark}
                          style={styles.icon14}
                          contentFit="contain"
                          transition={0}
                        />
                        <Text style={styles.factorsTitle}>Faktor yang mempengaruhi</Text>
                      </View>
                      {factors.map((factor, idx) => (
                        <View key={idx} style={styles.factorRow}>
                          <View style={styles.factorBullet} />
                          <Text style={styles.factorText}>{factor}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </>
              ) : (
                <Text style={styles.fallbackText}>
                  Estimasi durasi belum tersedia untuk tugas ini. Kamu tetap bisa melanjutkan
                  penjadwalan manual.
                </Text>
              )}
            </View>

            <View style={styles.actions}>
              <PrimaryButton label="Kembali ke Beranda" onPress={() => router.replace('/hari-ini')} />
              <Pressable
                onPress={handleDelete}
                disabled={deleting}
                style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
              >
                <Text style={styles.deleteText}>{deleting ? 'Menghapus...' : 'Hapus Tugas'}</Text>
              </Pressable>
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surfaceCanvas },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 18,
    paddingRight: 20,
    paddingBottom: 8,
  },
  headerTitle: {
    fontFamily: fonts.fredokaSemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.inkPrimary,
  },
  headerSpacer: { width: 48 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
  centerCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  card: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    padding: 18,
    gap: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  coursePill: {
    backgroundColor: colors.courseSageBg,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  coursePillText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.courseSageText,
  },
  statusPill: {
    backgroundColor: '#f2efe9',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  taskTitle: {
    fontFamily: fonts.fredokaSemiBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.inkPrimary,
  },
  metaList: { gap: 10 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaChip: {
    backgroundColor: colors.surfaceCanvas,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  estimateCard: {
    backgroundColor: colors.courseSageBg,
    borderWidth: 1,
    borderColor: '#cfe3d8',
    borderRadius: radius.lg,
    padding: 18,
    gap: 14,
  },
  estimateHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  estimateIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  estimateTitleWrap: { flex: 1, gap: 2 },
  estimateLabel: {
    fontFamily: fonts.jakartaBold,
    fontSize: 15,
    color: colors.courseSageText,
  },
  estimateSub: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  durationHero: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: colors.surfaceCard,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  durationValue: {
    fontFamily: fonts.fredokaSemiBold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.brandPrimary,
  },
  rangePill: {
    backgroundColor: colors.courseSageBg,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  rangeText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.courseSageText,
  },
  factorsSection: { gap: 8 },
  factorsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  factorsTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    color: colors.courseSageText,
  },
  factorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingLeft: 4 },
  factorBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.brandPrimary,
    marginTop: 6,
  },
  factorText: {
    flex: 1,
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.inkPrimary,
  },
  fallbackText: {
    fontFamily: fonts.jakartaMedium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.inkSecondary,
  },
  actions: { gap: 10, marginTop: 6 },
  deleteBtn: {
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: '#f5c2c0',
    backgroundColor: '#fdecec',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { fontFamily: fonts.jakartaBold, fontSize: 14, color: colors.danger },
  icon14: { width: 14, height: 14 },
  icon16: { width: 16, height: 16 },
  icon20: { width: 20, height: 20 },
  pressed: { opacity: 0.72 },
});
