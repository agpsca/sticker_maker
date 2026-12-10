import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { MediaType } from '@/lib/constants';

export interface StoredSticker {
  id: string;
  ownerId?: string;
  userId?: string;
  author?: string;
  title: string;
  mediaUrl: string;
  coverUrl: string | null;
  mediaType: MediaType;
  hasSound: boolean;
  duration: number;
  status: string;
  kind: string;
  createdAt: number;
}

export interface StoredUpload {
  id: string;
  file: string;
  ownerId?: string;
  userId?: string;
  mediaType: MediaType;
  createdAt: number;
}

interface LegacyUser {
  id?: string;
  nome?: string;
}

export interface Database {
  stickers: StoredSticker[];
  uploads: StoredUpload[];
}

interface StoreState {
  databasePromise?: Promise<Database>;
  mutationQueue: Promise<void>;
}

const DATA_DIR = path.join(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const globalStore = globalThis as typeof globalThis & { stickerMakerStore?: StoreState };
const state = globalStore.stickerMakerStore ?? { mutationQueue: Promise.resolve() };
globalStore.stickerMakerStore = state;

function initialDatabase(): Database {
  return { stickers: [], uploads: [] };
}

async function writeDatabase(database: Database): Promise<void> {
  const temporaryFile = `${DB_FILE}.tmp`;
  await writeFile(temporaryFile, JSON.stringify(database, null, 2), { mode: 0o600 });
  await rename(temporaryFile, DB_FILE);
}

async function loadDatabase(): Promise<Database> {
  await mkdir(UPLOADS_DIR, { recursive: true });

  let source: string;
  try {
    source = await readFile(DB_FILE, 'utf8');
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    const database = initialDatabase();
    await writeDatabase(database);
    return database;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch (error) {
    throw new Error(`O banco ${DB_FILE} está corrompido. O arquivo foi preservado; corrija-o ou restaure um backup.`, { cause: error });
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`O banco ${DB_FILE} tem uma estrutura inválida. O arquivo foi preservado.`);
  }

  const record = parsed as Record<string, unknown>;
  const database: Database = {
    stickers: Array.isArray(record.stickers) ? record.stickers as StoredSticker[] : [],
    uploads: Array.isArray(record.uploads) ? record.uploads as StoredUpload[] : [],
  };
  const legacyUsers = Array.isArray(record.users) ? record.users as LegacyUser[] : [];
  const hadLegacyData = 'users' in record || 'votes' in record || 'notifications' in record;

  for (const sticker of database.stickers) {
    if (!sticker.author && sticker.userId) {
      sticker.author = legacyUsers.find((user) => user.id === sticker.userId)?.nome || 'Comunidade';
    }
  }

  if (hadLegacyData) await writeDatabase(database);
  return database;
}

function databasePromise(): Promise<Database> {
  state.databasePromise ??= loadDatabase();
  return state.databasePromise;
}

export async function readDatabase(): Promise<Database> {
  await state.mutationQueue;
  return databasePromise();
}

export async function mutateDatabase<T>(mutator: (database: Database) => Promise<T> | T): Promise<T> {
  const task = state.mutationQueue.then(async () => {
    const current = await databasePromise();
    const workingCopy = structuredClone(current);
    const result = await mutator(workingCopy);
    await writeDatabase(workingCopy);
    state.databasePromise = Promise.resolve(workingCopy);
    return result;
  });

  state.mutationQueue = task.then(() => undefined, () => undefined);
  return task;
}
