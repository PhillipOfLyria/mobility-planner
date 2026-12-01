import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { Exercise, Plan } from './db';

const FORMAT = 'mobility-planner-backup';
const FORMAT_VERSION = 1;

interface PlanItemRow {
  id: number;
  plan_id: number;
  exercise_id: number;
  position: number;
  mode: string;
  amount: number;
}

interface BackupData {
  format: string;
  version: number;
  created_at: number;
  exercises: Exercise[];
  plans: Plan[];
  plan_items: PlanItemRow[];
}

export interface BackupStats {
  exercises: number;
  plans: number;
  media: number;
}

function mediaDir(): Directory {
  const dir = new Directory(Paths.document, 'media');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

function isSafeName(name: string): boolean {
  return /^[A-Za-z0-9._-]+$/.test(name) && !name.startsWith('.');
}

function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

export async function getStats(db: SQLiteDatabase): Promise<BackupStats> {
  const ex = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises');
  const pl = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM plans');
  const md = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises WHERE media_file IS NOT NULL');
  return { exercises: ex?.n ?? 0, plans: pl?.n ?? 0, media: md?.n ?? 0 };
}

/** Tworzy plik .zip (data.json + media/) i otwiera arkusz udostępniania iOS. */
export async function exportBackup(db: SQLiteDatabase): Promise<BackupStats> {
  const exercises = await db.getAllAsync<Exercise>('SELECT * FROM exercises');
  const plans = await db.getAllAsync<Plan>('SELECT * FROM plans');
  const plan_items = await db.getAllAsync<PlanItemRow>('SELECT * FROM plan_items');

  const data: BackupData = {
    format: FORMAT,
    version: FORMAT_VERSION,
    created_at: Date.now(),
    exercises,
    plans,
    plan_items,
  };

  const files: Zippable = { 'data.json': strToU8(JSON.stringify(data)) };
  const media: Record<string, Uint8Array> = {};
  let mediaCount = 0;
  for (const e of exercises) {
    if (!e.media_file) continue;
    const f = new File(mediaDir(), e.media_file);
    if (!f.exists) continue;
    media[e.media_file] = await f.bytes();
    mediaCount += 1;
  }
  // GIF i wideo są już skompresowane, więc zapisujemy je bez kompresji (szybciej).
  files.media = [media, { level: 0 }];

  const zipped = zipSync(files, { level: 6 });
  const out = new File(Paths.cache, `mobility-planner_${stamp()}.zip`);
  if (out.exists) out.delete();
  out.create();
  await out.write(zipped);

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Udostępnianie plików nie jest dostępne na tym urządzeniu.');
  }
  await Sharing.shareAsync(out.uri, {
    mimeType: 'application/zip',
    UTI: 'public.zip-archive',
    dialogTitle: 'Zapisz kopię zapasową',
  });
  return { exercises: exercises.length, plans: plans.length, media: mediaCount };
}

export interface PickedBackup {
  data: BackupData;
  media: Record<string, Uint8Array>;
  stats: BackupStats;
}

/** Wybór pliku .zip i sprawdzenie, czy to kopia z tej aplikacji. Nic jeszcze nie zmienia. */
export async function pickBackup(): Promise<PickedBackup | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/zip', 'public.zip-archive'],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.length) return null;

  const bytes = await new File(res.assets[0].uri).bytes();
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes);
  } catch {
    throw new Error('To nie jest prawidłowy plik .zip.');
  }
  const json = entries['data.json'];
  if (!json) throw new Error('W pliku brakuje data.json. To nie jest kopia z Mobility Planner.');

  let data: BackupData;
  try {
    data = JSON.parse(strFromU8(json));
  } catch {
    throw new Error('Plik data.json jest uszkodzony.');
  }
  if (data.format !== FORMAT) throw new Error('To nie jest kopia z Mobility Planner.');
  if (data.version > FORMAT_VERSION) {
    throw new Error('Kopia pochodzi z nowszej wersji aplikacji. Zaktualizuj aplikację.');
  }
  if (!Array.isArray(data.exercises) || !Array.isArray(data.plans) || !Array.isArray(data.plan_items)) {
    throw new Error('Kopia jest niekompletna.');
  }

  const media: Record<string, Uint8Array> = {};
  for (const [path, content] of Object.entries(entries)) {
    if (!path.startsWith('media/')) continue;
    const name = path.slice('media/'.length);
    if (name && isSafeName(name)) media[name] = content;
  }

  return {
    data,
    media,
    stats: { exercises: data.exercises.length, plans: data.plans.length, media: Object.keys(media).length },
  };
}

/** Zastępuje całą bazę i media zawartością kopii. */
export async function restoreBackup(db: SQLiteDatabase, backup: PickedBackup): Promise<void> {
  const { data, media } = backup;
  const dir = mediaDir();
  const oldFiles = dir.list().filter((e): e is File => e instanceof File).map((f) => f.name);

  // 1. Najpierw zapisujemy nowe media; jeśli coś pójdzie źle, sprzątamy tylko je.
  const written: string[] = [];
  try {
    for (const [name, content] of Object.entries(media)) {
      const f = new File(dir, name);
      if (f.exists) f.delete();
      f.create();
      await f.write(content);
      written.push(name);
    }

    // 2. Podmiana danych w jednej transakcji.
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM plan_items');
      await db.runAsync('DELETE FROM plans');
      await db.runAsync('DELETE FROM exercises');
      for (const e of data.exercises) {
        const file = e.media_file && media[e.media_file] ? e.media_file : null;
        await db.runAsync(
          `INSERT INTO exercises (id, name, description, type, mode, amount, media_file, media_kind, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          e.id, e.name, e.description ?? '', e.type, e.mode, e.amount,
          file, file ? e.media_kind : null, e.created_at, e.updated_at,
        );
      }
      for (const p of data.plans) {
        await db.runAsync(
          'INSERT INTO plans (id, name, rest_seconds, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
          p.id, p.name, p.rest_seconds, p.created_at, p.updated_at,
        );
      }
      for (const i of data.plan_items) {
        await db.runAsync(
          'INSERT INTO plan_items (id, plan_id, exercise_id, position, mode, amount) VALUES (?, ?, ?, ?, ?, ?)',
          i.id, i.plan_id, i.exercise_id, i.position, i.mode, i.amount,
        );
      }
    });
  } catch (err) {
    for (const name of written) {
      if (!oldFiles.includes(name)) {
        try {
          new File(dir, name).delete();
        } catch {}
      }
    }
    throw err;
  }

  // 3. Usuwamy stare media, których nowa baza nie używa.
  const keep = new Set(Object.keys(media));
  for (const name of oldFiles) {
    if (keep.has(name)) continue;
    try {
      new File(dir, name).delete();
    } catch {}
  }
}
