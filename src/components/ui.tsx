import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Mode } from '../lib/db';
import { colors } from '../lib/theme';

export const STEP: Record<Mode, number> = { time: 5, reps: 1 };
export const MIN: Record<Mode, number> = { time: 5, reps: 1 };
export const MAX: Record<Mode, number> = { time: 3600, reps: 999 };
export const DEFAULT_AMOUNT: Record<Mode, number> = { time: 30, reps: 10 };

export function clampAmount(mode: Mode, value: number): number {
  return Math.min(MAX[mode], Math.max(MIN[mode], Math.round(value)));
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.segment, active && styles.segmentActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const MODE_OPTIONS: { value: Mode; label: string }[] = [
  { value: 'time', label: 'Czas' },
  { value: 'reps', label: 'Powtórzenia' },
];

/** Przyciski -/+ z polem do wpisania liczby (sekundy albo powtórzenia). */
export function AmountStepper({
  mode,
  value,
  onChange,
  unit,
  step,
  min,
}: {
  mode: Mode;
  value: number;
  onChange: (v: number) => void;
  unit?: string;
  step?: number;
  min?: number;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value, mode]);

  const s = step ?? STEP[mode];
  const lo = min ?? MIN[mode];
  const set = (v: number) => onChange(Math.min(MAX[mode], Math.max(lo, Math.round(v))));

  return (
    <View style={styles.stepper}>
      <Pressable style={styles.stepBtn} onPress={() => set(value - s)} accessibilityLabel="Zmniejsz">
        <Ionicons name="remove" size={24} color={colors.text} />
      </Pressable>
      <View style={styles.amountBox}>
        <TextInput
          value={text}
          onChangeText={(t) => setText(t.replace(/[^0-9]/g, ''))}
          onEndEditing={() => {
            const n = Number(text);
            if (text === '' || Number.isNaN(n)) setText(String(value));
            else set(n);
          }}
          keyboardType="number-pad"
          style={styles.amountInput}
          maxLength={4}
          selectTextOnFocus
          accessibilityLabel={mode === 'time' ? 'Czas w sekundach' : 'Liczba powtórzeń'}
        />
        <Text style={styles.amountUnit}>{unit ?? (mode === 'time' ? 's' : 'powt.')}</Text>
      </View>
      <Pressable style={styles.stepBtn} onPress={() => set(value + s)} accessibilityLabel="Zwiększ">
        <Ionicons name="add" size={24} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  segmented: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12, backgroundColor: colors.surface2 },
  segment: { flex: 1, height: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segmentActive: { backgroundColor: colors.accent },
  segmentText: { color: colors.text, fontSize: 14, fontWeight: '500' },
  segmentTextActive: { color: colors.onAccent, fontWeight: '600' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepBtn: {
    width: 56,
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountBox: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  amountInput: { color: colors.text, fontSize: 32, fontWeight: '700', minWidth: 60, textAlign: 'right', padding: 0 },
  amountUnit: { color: colors.muted, fontSize: 16, fontWeight: '500' },
});
