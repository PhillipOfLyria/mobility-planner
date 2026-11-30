import type { SQLiteDatabase } from 'expo-sqlite';

export type ExerciseType = 'mobility' | 'strength' | 'stretch';
export type Mode = 'time' | 'reps';
export type MediaKind = 'image' | 'video';

export interface Exercise {
  id: number;
  name: string;
  description: string;
  type: ExerciseType;
  mode: Mode;
  /** Sekundy dla trybu 'time', liczba powtórzeń dla 'reps'. */
  amount: number;
  /** Sama nazwa pliku w katalogu media/ (bez ścieżki, bo ścieżka kontenera iOS zmienia się po aktualizacji). */
  media_file: string | null;
  media_kind: MediaKind | null;
  created_at: number;
  updated_at: number;
}

export type ExerciseInput = Omit<Exercise, 'id' | 'created_at' | 'updated_at'>;

export const DB_NAME = 'mobility.db';

// Każdy element tablicy to jedna migracja. Nowe dopisujemy tylko na końcu.
const MIGRATIONS: string[] = [
  `
  CREATE TABLE exercises (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL CHECK (type IN ('mobility', 'strength', 'stretch')),
    mode TEXT NOT NULL CHECK (mode IN ('time', 'reps')),
    amount INTEGER NOT NULL,
    media_file TEXT,
    media_kind TEXT CHECK (media_kind IN ('image', 'video')),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    rest_seconds INTEGER NOT NULL DEFAULT 5,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE plan_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('time', 'reps')),
    amount INTEGER NOT NULL
  );
  CREATE INDEX idx_plan_items_plan ON plan_items(plan_id, position);
  `,
];

export async function migrate(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
    });
    version += 1;
    await db.execAsync(`PRAGMA user_version = ${version}`);
  }
}

export async function listExercises(db: SQLiteDatabase): Promise<Exercise[]> {
  return db.getAllAsync<Exercise>('SELECT * FROM exercises ORDER BY name COLLATE NOCASE');
}

export async function getExercise(db: SQLiteDatabase, id: number): Promise<Exercise | null> {
  return db.getFirstAsync<Exercise>('SELECT * FROM exercises WHERE id = ?', id);
}

export async function createExercise(db: SQLiteDatabase, e: ExerciseInput): Promise<number> {
  const now = Date.now();
  const res = await db.runAsync(
    `INSERT INTO exercises (name, description, type, mode, amount, media_file, media_kind, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    e.name, e.description, e.type, e.mode, e.amount, e.media_file, e.media_kind, now, now,
  );
  return res.lastInsertRowId;
}

export async function updateExercise(db: SQLiteDatabase, id: number, e: ExerciseInput): Promise<void> {
  await db.runAsync(
    `UPDATE exercises SET name = ?, description = ?, type = ?, mode = ?, amount = ?,
       media_file = ?, media_kind = ?, updated_at = ? WHERE id = ?`,
    e.name, e.description, e.type, e.mode, e.amount, e.media_file, e.media_kind, Date.now(), id,
  );
}

export async function deleteExercise(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM exercises WHERE id = ?', id);
}

// Plany

export interface Plan {
  id: number;
  name: string;
  rest_seconds: number;
  created_at: number;
  updated_at: number;
}

export interface PlanSummary extends Plan {
  item_count: number;
  /** Szacowany czas w sekundach (powtórzenie liczone jako 3 s, plus przerwy). */
  est_seconds: number;
}

/** Element planu razem z danymi ćwiczenia. */
export interface PlanItem {
  id: number;
  plan_id: number;
  exercise_id: number;
  position: number;
  mode: Mode;
  amount: number;
  name: string;
  description: string;
  type: ExerciseType;
  media_file: string | null;
  media_kind: MediaKind | null;
}

export const SECONDS_PER_REP = 3;

export function estimateSeconds(items: { mode: Mode; amount: number }[], restSeconds: number): number {
  const work = items.reduce((s, i) => s + (i.mode === 'time' ? i.amount : i.amount * SECONDS_PER_REP), 0);
  return work + Math.max(0, items.length - 1) * restSeconds;
}

export async function listPlans(db: SQLiteDatabase): Promise<PlanSummary[]> {
  const plans = await db.getAllAsync<Plan>('SELECT * FROM plans ORDER BY updated_at DESC');
  const items = await db.getAllAsync<{ plan_id: number; mode: Mode; amount: number }>(
    'SELECT plan_id, mode, amount FROM plan_items',
  );
  return plans.map((p) => {
    const own = items.filter((i) => i.plan_id === p.id);
    return { ...p, item_count: own.length, est_seconds: estimateSeconds(own, p.rest_seconds) };
  });
}

export async function getPlan(db: SQLiteDatabase, id: number): Promise<Plan | null> {
  return db.getFirstAsync<Plan>('SELECT * FROM plans WHERE id = ?', id);
}

export async function createPlan(db: SQLiteDatabase, name: string): Promise<number> {
  const now = Date.now();
  const res = await db.runAsync(
    'INSERT INTO plans (name, rest_seconds, created_at, updated_at) VALUES (?, 5, ?, ?)',
    name, now, now,
  );
  return res.lastInsertRowId;
}

export async function updatePlan(
  db: SQLiteDatabase,
  id: number,
  fields: { name?: string; rest_seconds?: number },
): Promise<void> {
  const plan = await getPlan(db, id);
  if (!plan) return;
  await db.runAsync(
    'UPDATE plans SET name = ?, rest_seconds = ?, updated_at = ? WHERE id = ?',
    fields.name ?? plan.name, fields.rest_seconds ?? plan.rest_seconds, Date.now(), id,
  );
}

export async function deletePlan(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM plans WHERE id = ?', id);
}

export async function duplicatePlan(db: SQLiteDatabase, id: number): Promise<number | null> {
  const plan = await getPlan(db, id);
  if (!plan) return null;
  let newId = 0;
  await db.withTransactionAsync(async () => {
    const now = Date.now();
    const res = await db.runAsync(
      'INSERT INTO plans (name, rest_seconds, created_at, updated_at) VALUES (?, ?, ?, ?)',
      `${plan.name} (kopia)`, plan.rest_seconds, now, now,
    );
    newId = res.lastInsertRowId;
    await db.runAsync(
      `INSERT INTO plan_items (plan_id, exercise_id, position, mode, amount)
       SELECT ?, exercise_id, position, mode, amount FROM plan_items WHERE plan_id = ?`,
      newId, id,
    );
  });
  return newId;
}

export async function listPlanItems(db: SQLiteDatabase, planId: number): Promise<PlanItem[]> {
  return db.getAllAsync<PlanItem>(
    `SELECT pi.id, pi.plan_id, pi.exercise_id, pi.position, pi.mode, pi.amount,
            e.name, e.description, e.type, e.media_file, e.media_kind
     FROM plan_items pi JOIN exercises e ON e.id = pi.exercise_id
     WHERE pi.plan_id = ? ORDER BY pi.position`,
    planId,
  );
}

/** Dodaje ćwiczenia na koniec planu z ich domyślnym czasem lub powtórzeniami. */
export async function addPlanItems(db: SQLiteDatabase, planId: number, exerciseIds: number[]): Promise<void> {
  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<{ maxPos: number | null }>(
      'SELECT MAX(position) AS maxPos FROM plan_items WHERE plan_id = ?', planId,
    );
    let pos = (row?.maxPos ?? -1) + 1;
    for (const exId of exerciseIds) {
      await db.runAsync(
        `INSERT INTO plan_items (plan_id, exercise_id, position, mode, amount)
         SELECT ?, id, ?, mode, amount FROM exercises WHERE id = ?`,
        planId, pos, exId,
      );
      pos += 1;
    }
    await db.runAsync('UPDATE plans SET updated_at = ? WHERE id = ?', Date.now(), planId);
  });
}

export async function updatePlanItem(db: SQLiteDatabase, itemId: number, mode: Mode, amount: number): Promise<void> {
  await db.runAsync('UPDATE plan_items SET mode = ?, amount = ? WHERE id = ?', mode, amount, itemId);
}

export async function removePlanItem(db: SQLiteDatabase, itemId: number): Promise<void> {
  await db.runAsync('DELETE FROM plan_items WHERE id = ?', itemId);
}

/** Zapisuje kolejność: indeks w tablicy staje się pozycją. */
export async function reorderPlanItems(db: SQLiteDatabase, orderedIds: number[]): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (let i = 0; i < orderedIds.length; i++) {
      await db.runAsync('UPDATE plan_items SET position = ? WHERE id = ?', i, orderedIds[i]);
    }
  });
}

/** Ile planów zawiera dane ćwiczenie (do ostrzeżenia przy usuwaniu). */
export async function countPlansUsingExercise(db: SQLiteDatabase, id: number): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(DISTINCT plan_id) AS n FROM plan_items WHERE exercise_id = ?', id,
  );
  return row?.n ?? 0;
}
