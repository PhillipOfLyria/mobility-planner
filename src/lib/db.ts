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

/** Ile planów zawiera dane ćwiczenie (do ostrzeżenia przy usuwaniu). */
export async function countPlansUsingExercise(db: SQLiteDatabase, id: number): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(DISTINCT plan_id) AS n FROM plan_items WHERE exercise_id = ?', id,
  );
  return row?.n ?? 0;
}
