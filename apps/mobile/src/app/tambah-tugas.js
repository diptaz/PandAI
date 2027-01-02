import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackButton from '../components/BackButton';
import DatePickerSheet, { formatShortDateID } from '../components/DatePickerSheet';
import PrimaryButton from '../components/PrimaryButton';
import TimePickerSheet from '../components/TimePickerSheet';
import { useAuth } from '../context/AuthContext';
import { coursesApi, tasksApi } from '../lib/tasksApi';
import { colors, fonts, radius, spacing, typography } from '../theme/tokens';

const ICONS = {
  check: require('../../assets/icons/task/check.svg'),
  search: require('../../assets/icons/task/search.svg'),
  chevronDown: require('../../assets/icons/task/chevron-down.svg'),
  minus: require('../../assets/icons/task/minus.svg'),
  plus: require('../../assets/icons/task/plus.svg'),
  calendar: require('../../assets/icons/task/calendar.svg'),
  clock: require('../../assets/icons/task/clock.svg'),
  clockSage: require('../../assets/icons/task/clock-sage.svg'),
};

const TASK_TYPES = [
  { key: 'laporan', label: 'Laporan', unit: 'halaman', shortUnit: 'hal', basePerUnit: 0.35 },
  { key: 'coding', label: 'Coding', unit: 'fitur', shortUnit: 'fitur', basePerUnit: 0.65 },
  { key: 'soal_latihan', label: 'Latihan Soal', unit: 'soal', shortUnit: 'soal', basePerUnit: 0.16 },
  { key: 'presentasi', label: 'Presentasi', unit: 'slide', shortUnit: 'slide', basePerUnit: 0.22 },
  { key: 'belajar', label: 'Belajar', unit: 'bab', shortUnit: 'bab', basePerUnit: 0.4 },
];

const MASTERY_LABELS = {
  1: '1 — Sangat belum paham',
  2: '2 — Kurang paham',
  3: '3 — Cukup paham (default)',
  4: '4 — Paham',
  5: '5 — Sangat paham',
};

const WEIGHT_OPTIONS = [
  { key: 'rendah', label: 'Rendah', dot: '#2f6b4f' },
  { key: 'sedang', label: 'Sedang', dot: '#d49b2a' },
  { key: 'tinggi', label: 'Tinggi', dot: '#d98a5b' },
];

function previewDurationRange(typeMeta, size, mastery) {
  const factor = 1 + (3 - mastery) * 0.15;
  const est = Math.max(0.5, typeMeta.basePerUnit * size * factor);
  const min = Math.max(0.5, Math.round(est * 0.75 * 10) / 10);
  const max = Math.round(est * 1.25 * 10) / 10;
  return `${min.toFixed(1)}–${max.toFixed(1)} jam`;
}

// Figma: "Tambah Tugas - Form Manual" (777:8292) — US-5 / KAN-28.
// Connected to POST /courses/create, GET /courses/list, and POST /tasks/create (KAN-27).
export default function TambahTugas() {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();

  const [courses, setCourses] = useState([]);
  const [title, setTitle] = useState('');
  const [courseQuery, setCourseQuery] = useState('');
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [courseDropdownOpen, setCourseDropdownOpen] = useState(false);
  const [newCourseMastery, setNewCourseMastery] = useState(3);

  const [taskType, setTaskType] = useState('laporan');
  const [size, setSize] = useState(10);
  const [weight, setWeight] = useState('tinggi');

  const [deadlineDate, setDeadlineDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [deadlineTime, setDeadlineTime] = useState('23:59');
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [timeSheetOpen, setTimeSheetOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await coursesApi.list();
        const list = res.courses || [];
        setCourses(list);
      } catch (err) {
        if (err.status === 401) await signOut();
      }
    })();
  }, [signOut]);

  const trimmedCourse = courseQuery.trim();
  const filteredCourses = useMemo(() => {
    if (!trimmedCourse) return courses;
    const q = trimmedCourse.toLowerCase();
    return courses.filter((c) => c.name.toLowerCase().includes(q));
  }, [courses, trimmedCourse]);

  const exactCourseMatch = useMemo(
    () => courses.find((c) => c.name.toLowerCase() === trimmedCourse.toLowerCase()) || null,
    [courses, trimmedCourse],
  );

  const isCreatingNewCourse = Boolean(trimmedCourse) && !exactCourseMatch && !selectedCourse;
  const activeMastery = selectedCourse?.confidence_level ?? newCourseMastery;
  const activeTypeMeta = TASK_TYPES.find((t) => t.key === taskType) || TASK_TYPES[0];
  const liveEstimateLabel = previewDurationRange(activeTypeMeta, size, activeMastery);

  const handleSelectExistingCourse = (course) => {
    setSelectedCourse(course);
    setCourseQuery(course.name);
    setCourseDropdownOpen(false);
  };

  const handleSave = async () => {
    setError('');
    if (!title.trim()) {
      setError('Judul tugas tidak boleh kosong.');
      return;
    }
    if (!selectedCourse && !trimmedCourse) {
      setError('Pilih atau tulis nama mata kuliah terlebih dahulu.');
      return;
    }

    setSaving(true);
    try {
      let courseId = selectedCourse?.course_id || exactCourseMatch?.course_id;
      if (!courseId) {
        const created = await coursesApi.create({
          name: trimmedCourse,
          confidence_level: newCourseMastery,
        });
        courseId = created.course_id;
      }

      const [hh, mm] = deadlineTime.split(':').map(Number);
      const isoDeadline = new Date(
        deadlineDate.getFullYear(),
        deadlineDate.getMonth(),
        deadlineDate.getDate(),
        hh || 23,
        mm || 59,
        0,
      ).toISOString();

      const res = await tasksApi.create({
        title: title.trim(),
        course_id: courseId,
        type: taskType,
        size,
        deadline: isoDeadline,
      });

      router.replace({
        pathname: '/detail-tugas',
        params: { taskId: res.task_id },
      });
    } catch (err) {
      if (err.status === 401) {
        await signOut();
        return;
      }
      setError(err.message || 'Gagal menyimpan tugas. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="dark" />

      {/* Top Navigation & Mode Bar */}
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
        <BackButton />
        <View style={styles.modeBar}>
          <Pressable
            onPress={() =>
              Alert.alert('Tulis Bebas', 'Input tugas lewat kalimat bebas (US-2) akan segera hadir.')
            }
            style={styles.modeBtn}
          >
            <Text style={styles.modeText}>Tulis Bebas</Text>
          </Pressable>
          <View style={[styles.modeBtn, styles.modeBtnActive]}>
            <Text style={[styles.modeText, styles.modeTextActive]}>Form Manual</Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Card 1: Apa Tugasnya? */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Apa Tugasnya?</Text>

          <View style={styles.fieldGroup}>
            <Text style={typography.captionMeta}>Judul Tugas</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Laporan Normalisasi Database"
              placeholderTextColor={colors.inkPlaceholder}
              style={styles.titleInput}
              returnKeyType="next"
            />
            <View style={styles.divider} />
          </View>

          <View style={styles.courseSection}>
            <Text style={typography.captionMeta}>Mata Kuliah</Text>
            <View
              style={[
                styles.combobox,
                (courseDropdownOpen || isCreatingNewCourse) && styles.comboboxFocused,
              ]}
            >
              <Image source={ICONS.search} style={styles.icon18} contentFit="contain" transition={0} />
              <TextInput
                value={courseQuery}
                onChangeText={(text) => {
                  setCourseQuery(text);
                  setSelectedCourse(null);
                  setCourseDropdownOpen(true);
                }}
                onFocus={() => setCourseDropdownOpen(true)}
                placeholder="Cari atau tulis nama mata kuliah"
                placeholderTextColor={colors.inkPlaceholder}
                style={styles.comboboxInput}
              />
              <Pressable
                onPress={() => setCourseDropdownOpen((v) => !v)}
                hitSlop={10}
                accessibilityLabel="Buka daftar mata kuliah"
              >
                <Image
                  source={ICONS.chevronDown}
                  style={styles.icon16}
                  contentFit="contain"
                  transition={0}
                />
              </Pressable>
            </View>

            {/* Existing course dropdown or "+ Tambah matkul baru" */}
            {courseDropdownOpen ? (
              <View style={styles.dropdownCard}>
                {filteredCourses.map((c) => (
                  <Pressable
                    key={c.course_id}
                    onPress={() => handleSelectExistingCourse(c)}
                    style={({ pressed }) => [styles.dropdownRow, pressed && styles.pressed]}
                  >
                    <Text style={styles.dropdownRowText}>{c.name}</Text>
                    <Text style={typography.captionMeta}>Paham {c.confidence_level}/5</Text>
                  </Pressable>
                ))}
                {trimmedCourse && !exactCourseMatch ? (
                  <Pressable
                    onPress={() => setCourseDropdownOpen(false)}
                    style={styles.addCourseBanner}
                  >
                    <Text style={styles.addCourseText}>
                      + Tambah matkul baru: {trimmedCourse}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* Inline mastery selector when adding a new course */}
            {isCreatingNewCourse ? (
              <View style={styles.masteryCard}>
                <Text style={styles.masteryTitle}>Matkul baru! Seberapa paham kamu?</Text>
                <View style={styles.ratingRow}>
                  {[1, 2, 3, 4, 5].map((val) => {
                    const active = newCourseMastery === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => setNewCourseMastery(val)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[styles.ratingDot, active && styles.ratingDotSelected]}
                      >
                        <Text style={[styles.ratingText, active && styles.ratingTextSelected]}>
                          {val}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.masteryCaption}>{MASTERY_LABELS[newCourseMastery]}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Card 2: Detail & Skala */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Detail & Skala</Text>

          <View style={styles.fieldGroup}>
            <Text style={typography.captionMeta}>Tipe Tugas</Text>
            <View style={styles.typeGrid}>
              {TASK_TYPES.map((item) => {
                const active = taskType === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setTaskType(item.key)}
                    style={[styles.typeChip, active && styles.typeChipActive]}
                  >
                    {active ? (
                      <Image
                        source={ICONS.check}
                        style={styles.icon14}
                        contentFit="contain"
                        transition={0}
                      />
                    ) : null}
                    <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.sizeRow}>
            <Text style={styles.sizeLabel}>Ukuran</Text>
            <View style={styles.sizeControls}>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => setSize((s) => Math.max(1, s - 1))}
                  accessibilityLabel="Kurangi ukuran"
                  style={({ pressed }) => [styles.stepperBtn, pressed && styles.pressed]}
                >
                  <Image source={ICONS.minus} style={styles.icon20} contentFit="contain" transition={0} />
                </Pressable>
                <Text style={styles.sizeValue}>{size}</Text>
                <Pressable
                  onPress={() => setSize((s) => Math.min(200, s + 1))}
                  accessibilityLabel="Tambah ukuran"
                  style={({ pressed }) => [styles.stepperBtn, pressed && styles.pressed]}
                >
                  <Image source={ICONS.plus} style={styles.icon20} contentFit="contain" transition={0} />
                </Pressable>
              </View>

              <View style={styles.unitPill}>
                <Text style={styles.unitText}>{activeTypeMeta.unit}</Text>
              </View>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={typography.captionMeta}>Bobot / Prioritas</Text>
            <View style={styles.segmented}>
              {WEIGHT_OPTIONS.map((opt) => {
                const active = weight === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => setWeight(opt.key)}
                    style={[
                      styles.segment,
                      active &&
                        (opt.key === 'tinggi'
                          ? styles.segmentHighActive
                          : styles.segmentActive),
                    ]}
                  >
                    <View style={[styles.dot, { backgroundColor: opt.dot }]} />
                    <Text
                      style={[
                        styles.segmentText,
                        active &&
                          (opt.key === 'tinggi'
                            ? styles.segmentHighText
                            : styles.segmentTextActive),
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Card 3: Deadline */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Deadline</Text>
          <View style={styles.deadlineRow}>
            <View style={styles.dateCol}>
              <Text style={styles.smallLabel}>Tanggal</Text>
              <Pressable
                onPress={() => setDateSheetOpen(true)}
                style={({ pressed }) => [styles.pickerInput, pressed && styles.pressed]}
              >
                <Image source={ICONS.calendar} style={styles.icon18} contentFit="contain" transition={0} />
                <Text style={styles.pickerText} numberOfLines={1}>
                  {formatShortDateID(deadlineDate)}
                </Text>
                <Text style={styles.caret}>▾</Text>
              </Pressable>
            </View>

            <View style={styles.timeCol}>
              <Text style={styles.smallLabel}>Jam</Text>
              <Pressable
                onPress={() => setTimeSheetOpen(true)}
                style={({ pressed }) => [styles.pickerInput, pressed && styles.pressed]}
              >
                <Image source={ICONS.clock} style={styles.icon18} contentFit="contain" transition={0} />
                <Text style={styles.pickerText}>{deadlineTime}</Text>
                <Text style={styles.caret}>▾</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {error ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
        ) : null}
      </ScrollView>

      {/* Sticky Bottom Dock: Prediksi Durasi ML + CTA */}
      <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.estimateBar}>
          <View style={styles.estimateLeft}>
            <Image source={ICONS.clockSage} style={styles.icon18} contentFit="contain" transition={0} />
            <Text style={styles.estimateText}>Estimasi {liveEstimateLabel}</Text>
          </View>
          <View style={styles.estimateTags}>
            <View style={styles.factorTag}>
              <Text style={styles.factorTagText}>
                {size} {activeTypeMeta.shortUnit}
              </Text>
            </View>
            <View style={styles.factorTag}>
              <Text style={styles.factorTagText}>Paham {activeMastery}/5</Text>
            </View>
          </View>
        </View>

        <PrimaryButton label="Simpan & Jadwalkan" onPress={handleSave} loading={saving} />
      </View>

      <DatePickerSheet
        visible={dateSheetOpen}
        value={deadlineDate}
        onCancel={() => setDateSheetOpen(false)}
        onConfirm={(d) => {
          setDeadlineDate(d);
          setDateSheetOpen(false);
        }}
      />

      <TimePickerSheet
        visible={timeSheetOpen}
        title="Jam Deadline"
        value={deadlineTime}
        accent={colors.brandPrimary}
        onCancel={() => setTimeSheetOpen(false)}
        onConfirm={(t) => {
          setDeadlineTime(t);
          setTimeSheetOpen(false);
        }}
      />
    </KeyboardAvoidingView>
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
  modeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    borderRadius: radius.pill,
    padding: 4,
  },
  modeBtn: {
    width: 110,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnActive: { backgroundColor: colors.brandPrimary },
  modeText: { fontFamily: fonts.jakartaBold, fontSize: 13, lineHeight: 18, color: colors.inkPrimary },
  modeTextActive: { color: colors.brandOnPrimary },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingVertical: 12, gap: 12 },
  card: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 12,
  },
  cardTitle: {
    fontFamily: fonts.fredokaSemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.inkPrimary,
  },
  fieldGroup: { gap: 8 },
  titleInput: {
    fontFamily: fonts.jakartaBold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.inkPrimary,
    paddingVertical: 4,
  },
  divider: { height: 1, backgroundColor: '#efece6', width: '100%' },
  courseSection: { gap: 8 },
  combobox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.surfaceCanvas,
    borderWidth: 1,
    borderColor: colors.borderHairline,
  },
  comboboxFocused: { borderColor: colors.brandPrimary },
  comboboxInput: {
    flex: 1,
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkPrimary,
  },
  dropdownCard: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    borderRadius: 14,
    padding: 6,
    gap: 4,
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 9,
  },
  dropdownRowText: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 13,
    color: colors.inkPrimary,
  },
  addCourseBanner: {
    backgroundColor: colors.courseSageBg,
    borderRadius: 9,
    padding: 10,
  },
  addCourseText: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.courseSageText,
  },
  masteryCard: {
    backgroundColor: '#f2f7f4',
    borderWidth: 1,
    borderColor: '#d3e4da',
    borderRadius: radius.md,
    padding: 12,
    gap: 8,
  },
  masteryTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.courseSageText,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ratingDot: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1.5,
    borderColor: colors.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingDotSelected: {
    backgroundColor: colors.brandPrimary,
    borderColor: colors.brandPrimary,
  },
  ratingText: { fontFamily: fonts.jakartaBold, fontSize: 15, color: colors.inkPrimary },
  ratingTextSelected: { color: colors.brandOnPrimary },
  masteryCaption: {
    fontFamily: fonts.jakartaSemiBold,
    fontSize: 11,
    lineHeight: 16,
    color: colors.inkSecondary,
  },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    minWidth: '47%',
    flexGrow: 1,
  },
  typeChipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  typeChipText: { fontFamily: fonts.jakartaSemiBold, fontSize: 13, color: colors.inkPrimary },
  typeChipTextActive: { fontFamily: fonts.jakartaBold, color: colors.brandOnPrimary },
  sizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sizeLabel: { fontFamily: fonts.jakartaBold, fontSize: 13, color: colors.inkPrimary },
  sizeControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepperBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: '#f2efe9',
    borderWidth: 1,
    borderColor: colors.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeValue: {
    fontFamily: fonts.jakartaBold,
    fontSize: 16,
    color: colors.inkPrimary,
    textAlign: 'center',
    minWidth: 32,
  },
  unitPill: {
    backgroundColor: '#f2efe9',
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  unitText: { fontFamily: fonts.jakartaSemiBold, fontSize: 13, color: colors.inkPrimary },
  segmented: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 14,
    backgroundColor: '#f2efe9',
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  segmentActive: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1.5,
    borderColor: colors.borderHairline,
  },
  segmentHighActive: {
    backgroundColor: '#fbece2',
    borderWidth: 1.5,
    borderColor: '#d98a5b',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  segmentText: { fontFamily: fonts.jakartaSemiBold, fontSize: 13, color: colors.inkSecondary },
  segmentTextActive: { fontFamily: fonts.jakartaBold, color: colors.inkPrimary },
  segmentHighText: { fontFamily: fonts.jakartaBold, color: '#6d3717' },
  deadlineRow: { flexDirection: 'row', gap: 10 },
  dateCol: { flex: 1.6, gap: 6 },
  timeCol: { flex: 1, gap: 6 },
  smallLabel: { fontFamily: fonts.jakartaSemiBold, fontSize: 11, color: colors.inkSecondary },
  pickerInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 48,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: colors.surfaceCanvas,
    borderWidth: 1,
    borderColor: colors.borderHairline,
  },
  pickerText: {
    flex: 1,
    fontFamily: fonts.jakartaBold,
    fontSize: 12,
    color: colors.inkPrimary,
  },
  caret: { fontSize: 10, color: colors.inkSecondary },
  errorText: { ...typography.captionMeta, color: colors.danger },
  dock: {
    backgroundColor: colors.surfaceCanvas,
    borderTopWidth: 1,
    borderTopColor: colors.borderHairline,
    paddingTop: 12,
    paddingHorizontal: 20,
    gap: 12,
  },
  estimateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.courseSageBg,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  estimateLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  estimateText: { fontFamily: fonts.jakartaBold, fontSize: 14, color: colors.courseSageText },
  estimateTags: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  factorTag: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  factorTagText: { fontFamily: fonts.jakartaSemiBold, fontSize: 12, color: '#21503a' },
  icon14: { width: 14, height: 14 },
  icon16: { width: 16, height: 16 },
  icon18: { width: 18, height: 18 },
  icon20: { width: 20, height: 20 },
  pressed: { opacity: 0.72 },
});
