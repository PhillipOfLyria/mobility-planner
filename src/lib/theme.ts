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

export function formatAmount(mode: Mode, amount: number): string {
  return mode === 'time' ? formatSeconds(amount) : `${amount} powt.`;
}
