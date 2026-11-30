import type { ExerciseType, Mode } from './db';

export const colors = {
  bg: '#0F1214',
  surface: '#151A1D',
  surface2: '#1A2024',
  surface3: '#202A2F',
  border: '#2A343A',
  borderStrong: '#34414A',
  text: '#E8ECEE',
  muted: '#9AA5AB',
  accent: '#4FD1B5',
  onAccent: '#0B1512',
  danger: '#FF7A7A',
};

export const TYPE_ORDER: ExerciseType[] = ['mobility', 'strength', 'stretch'];

export const TYPE_META: Record<ExerciseType, { label: string; fg: string; bg: string }> = {
  mobility: { label: 'Mobilność', fg: '#6FE3CB', bg: '#14332D' },
  strength: { label: 'Wzmacnianie', fg: '#F5B861', bg: '#3A2A12' },
  stretch: { label: 'Rozciąganie', fg: '#B9A6FF', bg: '#2A2145' },
};

export function formatSeconds(total: number): string {
  if (total < 60) return `${total} s`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')} min`;
}

export function formatDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0 min';
  if (totalSeconds < 60) return `około ${totalSeconds} s`;
  return `około ${Math.round(totalSeconds / 60)} min`;
}

export function formatAmount(mode: Mode, amount: number): string {
  return mode === 'time' ? formatSeconds(amount) : `${amount} powt.`;
}

/** Odmiana: 1 ćwiczenie, 2-4 ćwiczenia, 5+ ćwiczeń. */
export function exerciseWord(n: number): string {
  if (n === 1) return 'ćwiczenie';
  const last = n % 10;
  const lastTwo = n % 100;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'ćwiczenia';
  return 'ćwiczeń';
}
