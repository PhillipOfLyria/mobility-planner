import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { MediaView } from '../../components/MediaView';
import { getPlan, listPlanItems, type Plan, type PlanItem } from '../../lib/db';
import { mediaUri } from '../../lib/media';
import { colors, formatAmount, TYPE_META } from '../../lib/theme';

const READY_SECONDS = 3;

type Phase =
  | { kind: 'ready' }
  | { kind: 'exercise'; index: number }
  | { kind: 'rest'; index: number } // index = ćwiczenie, które jest następne
  | { kind: 'done' };

function tapLight() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
function tapSuccess() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Odstępy od paska statusu i dolnej krawędzi. SafeAreaView w modalu pełnoekranowym
 * czasem dostaje 0 przy pierwszym renderze, więc bierzemy większą z wartości:
 * bieżącej z kontekstu albo zmierzonej przy starcie apki.
 */
function useScreenInsets() {
  const insets = useSafeAreaInsets();
  const initial = initialWindowMetrics?.insets;
  return {
    top: Math.max(insets.top, initial?.top ?? 0, 20),
    bottom: Math.max(insets.bottom, initial?.bottom ?? 0, 12),
  };
}

export default function WorkoutScreen() {
  useKeepAwake();
  const safe = useScreenInsets();
  const db = useSQLiteContext();
  const { planId } = useLocalSearchParams<{ planId: string }>();

  const [plan, setPlan] = useState<Plan | null>(null);
  const [items, setItems] = useState<PlanItem[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: 'ready' });
  const [remainingMs, setRemainingMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reps, setReps] = useState(0);

  const endAtRef = useRef<number | null>(null);
  const lastBeepRef = useRef<number | null>(null);
  const startedAtRef = useRef(Date.now());
  const [finishedAt, setFinishedAt] = useState<number | null>(null);

  useEffect(() => {
    const id = Number(planId);
    Promise.all([getPlan(db, id), listPlanItems(db, id)])
      .then(([p, its]) => {
        if (!p || its.length === 0) {
          router.back();
          return;
        }
        setPlan(p);
        setItems(its);
      })
      .catch((err) => Alert.alert('Błąd odczytu', String(err)));
  }, [db, planId]);

  /** Długość fazy w sekundach albo null, gdy faza nie ma odliczania (powtórzenia, koniec). */
  const phaseSeconds = useCallback(
    (p: Phase): number | null => {
      if (p.kind === 'ready') return READY_SECONDS;
      if (p.kind === 'rest') return plan?.rest_seconds ?? 0;
      if (p.kind === 'exercise') {
        const it = items[p.index];
        return it && it.mode === 'time' ? it.amount : null;
      }
      return null;
    },
    [items, plan],
  );

  const enter = useCallback(
    (p: Phase) => {
      setPhase(p);
      setReps(0);
      setPaused(false);
      lastBeepRef.current = null;
      const sec = phaseSeconds(p);
      if (sec !== null && sec > 0) {
        endAtRef.current = Date.now() + sec * 1000;
        setDurationMs(sec * 1000);
        setRemainingMs(sec * 1000);
      } else {
        endAtRef.current = null;
        setDurationMs(0);
        setRemainingMs(0);
      }
      if (p.kind === 'done') setFinishedAt(Date.now());
    },
    [phaseSeconds],
  );

  const nextPhase = useCallback(
    (p: Phase): Phase => {
      const restSec = plan?.rest_seconds ?? 0;
      if (p.kind === 'ready') return { kind: 'exercise', index: 0 };
      if (p.kind === 'rest') return { kind: 'exercise', index: p.index };
      if (p.kind === 'exercise') {
        if (p.index >= items.length - 1) return { kind: 'done' };
        return restSec > 0 ? { kind: 'rest', index: p.index + 1 } : { kind: 'exercise', index: p.index + 1 };
      }
      return p;
    },
    [items.length, plan],
  );

  const goNext = useCallback(() => enter(nextPhase(phase)), [enter, nextPhase, phase]);

  function goPrev() {
    if (phase.kind === 'exercise') enter({ kind: 'exercise', index: Math.max(0, phase.index - 1) });
    else if (phase.kind === 'rest') enter({ kind: 'exercise', index: Math.max(0, phase.index - 1) });
  }

  function togglePause() {
    if (endAtRef.current === null && !paused) return;
    if (paused) {
      endAtRef.current = Date.now() + remainingMs;
      setPaused(false);
    } else {
      endAtRef.current = null;
      setPaused(true);
    }
  }

  // Zawsze aktualna funkcja zakończenia fazy dla interwału.
  const completeRef = useRef<() => void>(() => {});
  completeRef.current = () => {
    tapSuccess();
    goNext();
  };

  // Odliczanie liczone od znacznika czasu, więc nie ucieka przy przycinaniu apki.
  const loaded = plan !== null;
  useEffect(() => {
    if (!loaded) return;
    const t = setInterval(() => {
      const endAt = endAtRef.current;
      if (endAt === null) return;
      const rem = endAt - Date.now();
      if (rem <= 0) {
        endAtRef.current = null;
        setRemainingMs(0);
        completeRef.current();
        return;
      }
      setRemainingMs(rem);
      const sec = Math.ceil(rem / 1000);
      if (sec <= 3 && lastBeepRef.current !== sec) {
        lastBeepRef.current = sec;
        tapLight();
      }
    }, 100);
    return () => clearInterval(t);
  }, [loaded]);

  // Start fazy przygotowania po wczytaniu planu.
  useEffect(() => {
    if (loaded) {
      startedAtRef.current = Date.now();
      enter({ kind: 'ready' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  function addRep() {
    if (phase.kind !== 'exercise') return;
    const target = items[phase.index]?.amount ?? 0;
    const n = reps + 1;
    setReps(n);
    if (n === target) tapSuccess();
    else tapLight();
  }

  function confirmExit() {
    if (phase.kind === 'done') {
      router.back();
      return;
    }
    Alert.alert('Przerwać trening?', undefined, [
      { text: 'Kontynuuj', style: 'cancel' },
      { text: 'Przerwij', style: 'destructive', onPress: () => router.back() },
    ]);
  }

  if (!plan || items.length === 0) {
    return (
      <View style={[styles.root, { justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (phase.kind === 'done') {
    const elapsed = (finishedAt ?? Date.now()) - startedAtRef.current;
    return (
      <View style={[styles.root, styles.doneRoot, { paddingTop: safe.top, paddingBottom: safe.bottom }]}>
        <View style={styles.doneIcon}>
          <Ionicons name="checkmark" size={56} color={colors.onAccent} />
        </View>
        <Text style={styles.doneTitle}>Plan ukończony</Text>
        <Text style={styles.doneName}>{plan.name}</Text>
        <View style={styles.doneStats}>
          <Stat label="Ćwiczenia" value={String(items.length)} />
          <Stat label="Czas" value={formatClock(elapsed)} />
        </View>
        <Pressable style={styles.primaryBtn} onPress={() => router.back()} accessibilityRole="button">
          <Text style={styles.primaryText}>Zakończ</Text>
        </Pressable>
      </View>
    );
  }

  const currentIndex = phase.kind === 'exercise' ? phase.index : phase.kind === 'rest' ? phase.index : 0;
  const current = items[currentIndex];
  const isExercise = phase.kind === 'exercise';
  const isReps = isExercise && current.mode === 'reps';
  const hasTimer = durationMs > 0;
  const following = isExercise ? items[currentIndex + 1] : undefined;
  const typeMeta = TYPE_META[current.type];

  const label =
    phase.kind === 'ready' ? 'Przygotuj się' : phase.kind === 'rest' ? 'Przerwa' : null;

  return (
    <View style={[styles.root, { paddingTop: safe.top, paddingBottom: safe.bottom }]}>
      {/* Pasek górny */}
      <View style={styles.topBar}>
        <Pressable onPress={confirmExit} hitSlop={10} style={styles.iconBtn} accessibilityLabel="Zakończ trening">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.planName} numberOfLines={1}>
          {plan.name}
        </Text>
        <Text style={styles.counter}>
          {currentIndex + 1} / {items.length}
        </Text>
      </View>
      <View style={styles.progress}>
        {items.map((it, i) => (
          <View
            key={it.id}
            style={[
              styles.progressSeg,
              (i < currentIndex || (i === currentIndex && isExercise)) && styles.progressDone,
            ]}
          />
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {label && <Text style={styles.phaseLabel}>{label}</Text>}
        {label && <Text style={styles.upNext}>Za chwilę: {current.name} · {formatAmount(current.mode, current.amount)}</Text>}

        <View style={[styles.media, !isExercise && styles.mediaDim]}>
          {current.media_file && current.media_kind ? (
            <MediaView uri={mediaUri(current.media_file)} kind={current.media_kind} />
          ) : (
            <Ionicons name="body-outline" size={72} color={colors.muted} />
          )}
        </View>

        {isExercise && (
          <View style={styles.titleBlock}>
            <Text style={[styles.tag, { color: typeMeta.fg, backgroundColor: typeMeta.bg }]}>{typeMeta.label}</Text>
            <Text style={styles.title}>{current.name}</Text>
            {!!current.description && <Text style={styles.description}>{current.description}</Text>}
          </View>
        )}

        {/* Odliczanie albo licznik powtórzeń */}
        {hasTimer ? (
          <TimerRing remainingMs={remainingMs} durationMs={durationMs} paused={paused} />
        ) : isReps ? (
          <Pressable onPress={addRep} style={styles.repsBox} accessibilityRole="button" accessibilityLabel="Policz powtórzenie">
            <Text style={styles.repsValue}>
              {reps}
              <Text style={styles.repsTarget}> / {current.amount}</Text>
            </Text>
            <Text style={styles.repsHint}>
              {reps >= current.amount ? 'Gotowe, przejdź dalej' : 'Dotknij, żeby liczyć powtórzenia'}
            </Text>
          </Pressable>
        ) : null}

        {following && (
          <Text style={styles.nextLine}>
            Następne: {following.name} · {formatAmount(following.mode, following.amount)}
          </Text>
        )}
      </ScrollView>

      {/* Sterowanie */}
      <View style={styles.controls}>
        <Pressable
          style={[styles.sideBtn, (phase.kind === 'ready' || (isExercise && currentIndex === 0)) && { opacity: 0.4 }]}
          onPress={goPrev}
          disabled={phase.kind === 'ready' || (isExercise && currentIndex === 0)}
          accessibilityLabel="Poprzednie ćwiczenie"
        >
          <Ionicons name="play-back" size={22} color={colors.text} />
        </Pressable>
        {hasTimer && (
          <Pressable style={styles.secondaryBtn} onPress={togglePause} accessibilityRole="button">
            <Ionicons name={paused ? 'play' : 'pause'} size={22} color={colors.text} />
            <Text style={styles.secondaryText}>{paused ? 'Wznów' : 'Pauza'}</Text>
          </Pressable>
        )}
        <Pressable style={styles.primaryBtnFlex} onPress={goNext} accessibilityRole="button">
          <Text style={styles.primaryText}>
            {phase.kind === 'exercise' && currentIndex === items.length - 1 ? 'Zakończ' : phase.kind === 'exercise' ? 'Dalej' : 'Pomiń'}
          </Text>
          <Ionicons name="arrow-forward" size={22} color={colors.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

const RING = 168;
const STROKE = 10;
const R = (RING - STROKE) / 2;
const C = 2 * Math.PI * R;

function TimerRing({ remainingMs, durationMs, paused }: { remainingMs: number; durationMs: number; paused: boolean }) {
  const progress = durationMs > 0 ? remainingMs / durationMs : 0;
  return (
    <View style={styles.ringWrap} accessibilityLabel={`Zostało ${formatClock(remainingMs)}`}>
      <Svg width={RING} height={RING} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={RING / 2} cy={RING / 2} r={R} stroke={colors.surface3} strokeWidth={STROKE} fill="none" />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={R}
          stroke={paused ? colors.muted : colors.accent}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${C} ${C}`}
          strokeDashoffset={C * (1 - progress)}
          fill="none"
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={styles.ringTime}>{formatClock(remainingMs)}</Text>
        <Text style={styles.ringSub}>{paused ? 'pauza' : `z ${formatClock(durationMs)}`}</Text>
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 52 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  planName: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  counter: { color: colors.muted, fontSize: 15, fontWeight: '600', minWidth: 44, textAlign: 'right', paddingRight: 8 },
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: 20, marginBottom: 12 },
  progressSeg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  progressDone: { backgroundColor: colors.accent },
  content: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  phaseLabel: { color: colors.accent, fontSize: 28, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  upNext: { color: colors.muted, fontSize: 15, textAlign: 'center', marginTop: -10 },
  media: {
    height: 240,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaDim: { opacity: 0.55, height: 180 },
  titleBlock: { gap: 8, alignItems: 'flex-start' },
  tag: { fontSize: 12, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  title: { color: colors.text, fontSize: 24, fontWeight: '700' },
  description: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  ringWrap: { alignSelf: 'center', width: RING, height: RING },
  ringCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 2 },
  ringTime: { color: colors.text, fontSize: 40, fontWeight: '700', fontVariant: ['tabular-nums'] },
  ringSub: { color: colors.muted, fontSize: 13 },
  repsBox: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 22,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  repsValue: { color: colors.text, fontSize: 56, fontWeight: '700', fontVariant: ['tabular-nums'] },
  repsTarget: { color: colors.muted, fontSize: 28, fontWeight: '600' },
  repsHint: { color: colors.muted, fontSize: 14 },
  nextLine: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  controls: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  sideBtn: {
    width: 56,
    height: 60,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    height: 60,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  primaryBtnFlex: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    height: 60,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: colors.onAccent, fontSize: 16, fontWeight: '700' },
  doneRoot: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  doneIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  doneTitle: { color: colors.text, fontSize: 28, fontWeight: '700' },
  doneName: { color: colors.muted, fontSize: 16 },
  doneStats: { flexDirection: 'row', gap: 12, marginVertical: 20 },
  stat: { minWidth: 120, alignItems: 'center', padding: 16, borderRadius: 16, backgroundColor: colors.surface, gap: 4 },
  statValue: { color: colors.text, fontSize: 24, fontWeight: '700' },
  statLabel: { color: colors.muted, fontSize: 13 },
  primaryBtn: {
    alignSelf: 'stretch',
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
