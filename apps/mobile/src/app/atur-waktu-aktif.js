import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import JipanBadge from '../components/jipan/JipanBadge';
import PrimaryButton from '../components/PrimaryButton';
import StepCarousel from '../components/StepCarousel';
import TimeDial from '../components/TimeDial';
import TimePickerSheet from '../components/TimePickerSheet';
import { useAuth } from '../context/AuthContext';
import { dayRhythm, formatDuration, isComplete, rangeLength, rangesOverlap } from '../lib/time';
import { usersApi } from '../lib/usersApi';
import { colors, fonts, radius, spacing, typography } from '../theme/tokens';

const icons = {
  moon: require('../../assets/icons/moon.svg'),
  sun: require('../../assets/icons/sun.svg'),
  chevron: require('../../assets/icons/kembali.svg'),
  dotSleep: require('../../assets/icons/dot-tidur.svg'),
  dotFocus: require('../../assets/icons/dot-fokus.svg'),
};

const BAR_COLORS = { sleep: colors.sleepBar, focus: colors.brandPrimary, free: colors.freeBar };
const EMPTY = { start: null, end: null };

// Figma values, used only as the picker's starting position.
const SUGGESTED = {
  sleep: { start: '23:00', end: '06:00' },
  focus: { start: '08:00', end: '20:00' },
};

const STEPS = [
  {
    key: 'sleep',
    title: 'Jam Tidur',
    question: 'Jam berapa biasanya kamu tidur dan bangun?',
    icon: icons.moon,
    iconSize: 16.758,
    startLabel: 'Mulai tidur',
    endLabel: 'Bangun',
    badgeSuffix: 'istirahat',
    palette: { bg: colors.sleepBg, border: colors.sleepBorder, text: colors.sleepText },
    dial: { arc: colors.sleepBar, handle: colors.sleepText, startIcon: 'moon', endIcon: 'sun' },
  },
  {
    key: 'focus',
    title: 'Jam Fokus Belajar',
    question: 'Kapan kamu paling enak buat belajar?',
    icon: icons.sun,
    iconSize: 18.467,
    startLabel: 'Mulai fokus',
    endLabel: 'Selesai fokus',
    badgeSuffix: 'aktif',
    palette: { bg: colors.focusBg, border: colors.focusBorder, text: colors.focusText },
    dial: { arc: colors.brandPrimary, handle: colors.brandPrimary, startIcon: 'play', endIcon: 'check' },
  },
];

// Figma: "PandAI · Atur jam aktifmu" (777:8560) — US-4, shown after register.
// Changed from the frame on request: times start empty, and the two cards
// are one stepped box (auto-advances once after the sleep times are set).
export default function AturWaktuAktif() {
  const insets = useSafeAreaInsets();
  const { markOnboarded, signOut } = useAuth();

  const [ranges, setRanges] = useState({ sleep: EMPTY, focus: EMPTY });
  const [step, setStep] = useState(0);
  const [editing, setEditing] = useState(null); // { stepKey, which, label }
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const autoAdvanced = useRef(false);

  const { sleep, focus } = ranges;
  const complete = isComplete(sleep) && isComplete(focus);
  let problem = '';
  if (complete && rangesOverlap(sleep, focus)) {
    problem = 'Jam tidur dan jam fokus belajar tidak boleh tumpang tindih.';
  } else if ([sleep, focus].some((r) => isComplete(r) && rangeLength(r) === 0)) {
    problem = 'Jam mulai dan jam selesai tidak boleh sama.';
  }

  // Live update (while dragging a dial handle).
  const setTime = (stepKey, which, value) =>
    setRanges((r) => ({ ...r, [stepKey]: { ...r[stepKey], [which]: value } }));

  // Final value (handle released / picker confirmed). The first time the
  // sleep card is complete, slide on to the focus card — only once.
  const commitTime = (stepKey, which, value) => {
    const next = { ...ranges[stepKey], [which]: value };
    setTime(stepKey, which, value);
    if (stepKey === 'sleep' && isComplete(next) && !autoAdvanced.current) {
      autoAdvanced.current = true;
      setTimeout(() => setStep(1), 600);
    }
  };
  const [dragging, setDragging] = useState(false);

  const save = async () => {
    if (!complete || problem) return;
    setError('');
    setSaving(true);
    try {
      await usersApi.savePreferences({
        sleep_hours: sleep,
        productive_hours: focus,
        routine_schedules: [],
        courses: [],
      });
      await markOnboarded();
      router.replace('/hari-ini');
    } catch (err) {
      if (err.status === 401) {
        await signOut();
        return;
      }
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const goTo = (i) => {
    autoAdvanced.current = true; // the user is navigating; no more auto-advance
    setStep(i);
  };

  const editingStep = editing && STEPS.find((s) => s.key === editing.stepKey);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <ScrollView contentContainerStyle={styles.content} scrollEnabled={!dragging}>
        {/* Compact greeting */}
        <View style={styles.greeting}>
          <View style={styles.tag}>
            <Text style={styles.tagText}>Langkah Terakhir</Text>
          </View>
          <View style={styles.greetingRow}>
            <JipanBadge />
            <View style={styles.greetingText}>
              <Text style={styles.h1}>Atur jam aktifmu dulu, yuk!</Text>
              <Text style={styles.greetingBody}>
                Biar JIPAN nggak naro jadwal belajar pas jam tidurmu.
              </Text>
            </View>
          </View>
        </View>

        <Stepper current={step} done={STEPS.map((s) => isComplete(ranges[s.key]))} onSelect={goTo} />

        <StepCarousel index={step} onIndexChange={goTo} swipeEnabled={!dragging}>
          {STEPS.map((s, i) => (
            <RangeCard
              key={s.key}
              step={s}
              range={ranges[s.key]}
              suggested={SUGGESTED[s.key]}
              context={
                s.key === 'focus' && isComplete(sleep)
                  ? { range: sleep, color: colors.sleepBar }
                  : s.key === 'sleep' && isComplete(focus)
                    ? { range: focus, color: 'rgba(47, 107, 79, 0.35)' }
                    : null
              }
              onEdit={(which, label) => setEditing({ stepKey: s.key, which, label })}
              onChange={(which, v) => setTime(s.key, which, v)}
              onCommit={(which, v) => commitTime(s.key, which, v)}
              onDragStateChange={setDragging}
              onPrev={i > 0 ? () => goTo(i - 1) : null}
              onNext={i < STEPS.length - 1 ? () => goTo(i + 1) : null}
              nextLabel={i < STEPS.length - 1 ? STEPS[i + 1].title : null}
              prevLabel={i > 0 ? STEPS[i - 1].title : null}
            />
          ))}
        </StepCarousel>

        <RhythmCard sleep={sleep} focus={focus} />

        {problem || error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {problem || error}
          </Text>
        ) : null}
      </ScrollView>

      {/* Bottom save dock */}
      <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 20) }]}>
        <Text style={styles.dockNote}>
          {complete
            ? 'Tenang, jam ini bisa kamu ubah kapan saja di Profil.'
            : 'Isi jam tidur dan jam fokus belajar dulu, ya.'}
        </Text>
        <PrimaryButton
          label="Simpan & Mulai"
          onPress={save}
          loading={saving}
          disabled={!complete || !!problem}
        />
      </View>

      <TimePickerSheet
        visible={!!editing}
        title={editing?.label}
        value={
          editing
            ? ranges[editing.stepKey][editing.which] ?? SUGGESTED[editing.stepKey][editing.which]
            : null
        }
        accent={editingStep?.palette.text}
        onCancel={() => setEditing(null)}
        onConfirm={(v) => {
          commitTime(editing.stepKey, editing.which, v);
          setEditing(null);
        }}
      />
    </View>
  );
}

// Two numbered steps joined by a line; tap to jump.
function Stepper({ current, done, onSelect }) {
  return (
    <View style={styles.stepper}>
      {STEPS.map((s, i) => {
        const active = i === current;
        const finished = done[i] && !active;
        return (
          <View key={s.key} style={[styles.stepItemWrap, i > 0 && { flex: 1 }]}>
            {i > 0 && <View style={[styles.stepLine, done[i - 1] && styles.stepLineDone]} />}
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Langkah ${i + 1}: ${s.title}`}
              onPress={() => onSelect(i)}
              hitSlop={8}
              style={styles.stepItem}
            >
              <View
                style={[
                  styles.stepDot,
                  active && styles.stepDotActive,
                  finished && styles.stepDotDone,
                ]}
              >
                <Text
                  style={[
                    styles.stepNum,
                    active && { color: colors.brandOnPrimary },
                    finished && { color: colors.courseSageText },
                  ]}
                >
                  {finished ? '✓' : i + 1}
                </Text>
              </View>
              <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>{s.title}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

function RangeCard({
  step,
  range,
  suggested,
  context,
  onEdit,
  onChange,
  onCommit,
  onDragStateChange,
  onPrev,
  onNext,
  prevLabel,
  nextLabel,
}) {
  const { palette, dial } = step;
  const filled = isComplete(range);
  const [width, setWidth] = useState(0);
  const dialSize = Math.min(width, 300);

  return (
    <View style={[styles.card, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <View style={styles.cardHeading}>
        <View style={styles.iconCircle}>
          <Image source={step.icon} style={{ width: step.iconSize, height: step.iconSize }} />
        </View>
        <Text style={styles.cardTitle}>{step.title}</Text>
        <View style={styles.badge}>
          <Text style={[styles.badgeText, { color: filled ? palette.text : colors.inkPlaceholder }]}>
            {filled ? `${formatDuration(rangeLength(range))} ${step.badgeSuffix}` : 'Belum diatur'}
          </Text>
        </View>
      </View>

      <Text style={styles.question}>{step.question}</Text>

      <View style={styles.dialArea} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {dialSize > 0 ? (
          <TimeDial
            size={dialSize}
            start={range.start}
            end={range.end}
            suggested={suggested}
            arcColor={dial.arc}
            handleColor={dial.handle}
            trackColor={colors.surfaceCard}
            surface={palette.bg}
            startIcon={dial.startIcon}
            endIcon={dial.endIcon}
            startLabel={step.startLabel}
            endLabel={step.endLabel}
            context={context?.range}
            contextColor={context?.color}
            onChange={onChange}
            onCommit={onCommit}
            onPressTime={(which) => onEdit(which, which === 'start' ? step.startLabel : step.endLabel)}
            onDragStateChange={onDragStateChange}
          />
        ) : null}
      </View>
      <Text style={styles.dialHint}>Geser ikon di lingkaran, atau ketuk jamnya.</Text>

      <View style={styles.cardFooter}>
        {onPrev ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Kembali ke ${prevLabel}`}
            onPress={onPrev}
            style={({ pressed }) => [styles.navGhost, { borderColor: palette.border }, pressed && styles.pressed]}
          >
            <Image source={icons.chevron} tintColor={colors.inkPrimary} style={styles.navIcon} />
            <Text style={styles.navGhostText}>{prevLabel}</Text>
          </Pressable>
        ) : (
          <View />
        )}
        {onNext ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Lanjut ke ${nextLabel}`}
            onPress={onNext}
            style={({ pressed }) => [styles.navPrimary, pressed && styles.pressed]}
          >
            <Text style={styles.navPrimaryText}>Lanjut</Text>
            <Image
              source={icons.chevron}
              tintColor={colors.brandOnPrimary}
              style={[styles.navIcon, { transform: [{ scaleX: -1 }] }]}
            />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

// Figma: "Gambaran 24 Jammu"
function RhythmCard({ sleep, focus }) {
  const anySet = isComplete(sleep) || isComplete(focus);
  return (
    <View style={styles.rhythmCard}>
      <Text style={styles.sectionTitle}>Gambaran 24 Jammu</Text>
      <View style={styles.rhythm}>
        <View style={styles.bar}>
          {dayRhythm(sleep, focus).map((seg, i) => (
            <View key={i} style={{ flex: seg.minutes, backgroundColor: BAR_COLORS[seg.kind] }} />
          ))}
        </View>
        <View style={styles.axis}>
          {['00:00', '06:00', '12:00', '18:00', '24:00'].map((t) => (
            <Text key={t} style={styles.meta11}>
              {t}
            </Text>
          ))}
        </View>
      </View>
      {anySet ? (
        <View style={styles.legend}>
          <LegendItem icon={icons.dotSleep} label="Tidur" />
          <LegendItem icon={icons.dotFocus} label="Slot Belajar Otomatis" />
        </View>
      ) : (
        <Text style={styles.meta11}>Gambaranmu muncul di sini setelah jamnya diisi.</Text>
      )}
    </View>
  );
}

function LegendItem({ icon, label }) {
  return (
    <View style={styles.legendItem}>
      <Image source={icon} style={{ width: 7, height: 7 }} />
      <Text style={styles.meta11}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surfaceCanvas },
  content: { gap: 18, paddingTop: 8, paddingHorizontal: 20, paddingBottom: spacing.xl },
  pressed: { opacity: 0.75 },

  greeting: { gap: 10 },
  tag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.courseSageBg,
  },
  tagText: { ...typography.captionMeta, color: colors.courseSageText },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  greetingText: { flex: 1, gap: 4 },
  h1: {
    fontFamily: fonts.fredokaSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.11,
    color: colors.inkPrimary,
  },
  greetingBody: { fontFamily: fonts.jakartaRegular, fontSize: 13, lineHeight: 18, color: colors.inkSecondary },

  // Stepper
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepItemWrap: { flexDirection: 'row', alignItems: 'center' },
  stepItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepLine: {
    flex: 1,
    height: 2,
    marginHorizontal: 10,
    borderRadius: 1,
    backgroundColor: colors.borderHairline,
  },
  stepLineDone: { backgroundColor: colors.brandPrimary },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderHairline,
    backgroundColor: colors.surfaceCard,
  },
  stepDotActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  stepDotDone: { backgroundColor: colors.courseSageBg, borderColor: colors.courseSageBg },
  stepNum: { fontFamily: fonts.jakartaBold, fontSize: 12, lineHeight: 16, color: colors.inkSecondary },
  stepLabel: { fontFamily: fonts.jakartaSemiBold, fontSize: 13, lineHeight: 18, color: colors.inkSecondary },
  stepLabelActive: { fontFamily: fonts.jakartaBold, color: colors.inkPrimary },

  // Card
  card: { gap: 14, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceCard,
  },
  cardTitle: { flex: 1, fontFamily: fonts.jakartaBold, fontSize: 15, lineHeight: 21, color: colors.inkPrimary },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceCard,
  },
  badgeText: { fontFamily: fonts.jakartaSemiBold, fontSize: 12, lineHeight: 16 },
  question: { fontFamily: fonts.jakartaRegular, fontSize: 13, lineHeight: 18, color: colors.inkSecondary },

  dialArea: { alignItems: 'center' },
  dialHint: { fontFamily: fonts.jakartaRegular, fontSize: 11, lineHeight: 16, color: colors.inkSecondary, textAlign: 'center', marginTop: -6 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 40,
    paddingLeft: 18,
    paddingRight: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary,
  },
  navPrimaryText: { fontFamily: fonts.jakartaBold, fontSize: 14, lineHeight: 20, color: colors.brandOnPrimary },
  navGhost: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 40,
    paddingLeft: 8,
    paddingRight: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    backgroundColor: colors.surfaceCard,
  },
  navGhostText: { fontFamily: fonts.jakartaBold, fontSize: 14, lineHeight: 20, color: colors.inkPrimary },
  navIcon: { width: 20, height: 20 },

  // Rhythm
  rhythmCard: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderHairline,
    backgroundColor: colors.surfaceCard,
  },
  sectionTitle: {
    fontFamily: fonts.jakartaBold,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.13,
    color: colors.inkPrimary,
  },
  rhythm: { gap: 4 },
  bar: { flexDirection: 'row', height: 14, borderRadius: 999, overflow: 'hidden' },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  meta11: { fontFamily: fonts.jakartaRegular, fontSize: 11, lineHeight: 16, color: colors.inkSecondary },
  legend: { flexDirection: 'row', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  error: { ...typography.captionMeta, color: colors.danger },

  dock: { gap: spacing.sm, paddingHorizontal: 20, paddingTop: spacing.sm },
  dockNote: {
    fontFamily: fonts.jakartaRegular,
    fontSize: 12,
    lineHeight: 16,
    color: colors.inkSecondary,
    textAlign: 'center',
  },
});
