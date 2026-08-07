/**
 * Session history and Koch progress persistence (ARCHITECTURE camada 1,
 * RNF-3.2, RNF-3.3). IndexedDB, not `localStorage`: session history grows
 * without bound over months of practice, unlike the handful of settings in
 * `storage/settings.ts`.
 *
 * "Esquema versionado com migração" (RNF-3.3) is not an IndexedDB version
 * bump for every shape change — bumping `DB_VERSION` for each new field
 * would mean rewriting `onupgradeneeded` every time `KochProgress` grows.
 * Instead, every record read back from the database goes through a
 * `sanitize*` function that fills in whatever a newer interface added,
 * the same pattern `storage/settings.ts` already uses for `localStorage`.
 * That is the actual migration: a user who practiced for three months
 * against an older `KochProgress` shape loads their progress today with
 * new fields defaulted, not discarded. `DB_VERSION` only bumps when the
 * *store layout itself* changes (new object store, new index).
 */

import { createInitialProgress, type CharStats, type KochProgress, type SessionResult } from '../../morse/session';

const DB_NAME = 'morse-training';
const DB_VERSION = 1;
const SESSIONS_STORE = 'sessions';
const PROGRESS_STORE = 'progress';
const PROGRESS_KEY = 'koch';

interface StoredProgress {
	key: typeof PROGRESS_KEY;
	value: KochProgress;
}

function openDb(): Promise<IDBDatabase> {
	if (typeof indexedDB === 'undefined') {
		return Promise.reject(new Error('IndexedDB unavailable (SSR or unsupported browser)'));
	}
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(SESSIONS_STORE)) {
				const store = db.createObjectStore(SESSIONS_STORE, { keyPath: 'id', autoIncrement: true });
				store.createIndex('startedAt', 'startedAt');
				store.createIndex('mode', 'mode');
			}
			if (!db.objectStoreNames.contains(PROGRESS_STORE)) {
				db.createObjectStore(PROGRESS_STORE, { keyPath: 'key' });
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

function txDone(tx: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error);
	});
}

/** Fills in whatever the current `CharStats` shape has that an older record might not. */
function sanitizeCharStats(raw: unknown): CharStats {
	const v = raw as Partial<CharStats> | null | undefined;
	return {
		correct: typeof v?.correct === 'number' ? v.correct : 0,
		wrong: typeof v?.wrong === 'number' ? v.wrong : 0,
		confusedWith: v?.confusedWith && typeof v.confusedWith === 'object' ? { ...v.confusedWith } : {}
	};
}

/** Migration point for `KochProgress`: backfills fields missing from an older stored shape. */
export function sanitizeProgress(raw: unknown): KochProgress {
	const fallback = createInitialProgress();
	const v = raw as Partial<KochProgress> | null | undefined;
	if (!v || typeof v !== 'object') return fallback;

	const perCharRaw = (v.perChar ?? {}) as Record<string, unknown>;
	const perChar: Record<string, CharStats> = {};
	for (const [char, stats] of Object.entries(perCharRaw)) {
		perChar[char] = sanitizeCharStats(stats);
	}

	return {
		unlockedCount: typeof v.unlockedCount === 'number' ? v.unlockedCount : fallback.unlockedCount,
		perChar,
		currentChar: typeof v.currentChar === 'string' ? v.currentChar : fallback.currentChar,
		recentCurrent: Array.isArray(v.recentCurrent) ? v.recentCurrent.filter((x) => typeof x === 'boolean') : []
	};
}

/** Migration point for `SessionResult`: drops a record too malformed to trust rather than crash the caller. */
function sanitizeSession(raw: unknown): SessionResult | undefined {
	const v = raw as Partial<SessionResult> | null | undefined;
	if (!v || typeof v !== 'object') return undefined;
	if (v.mode !== 'learn' && v.mode !== 'copy' && v.mode !== 'send') return undefined;
	if (typeof v.startedAt !== 'number' || typeof v.durationMs !== 'number') return undefined;
	if (!Array.isArray(v.attempts)) return undefined;

	return {
		mode: v.mode,
		startedAt: v.startedAt,
		durationMs: v.durationMs,
		attempts: v.attempts,
		accuracy: typeof v.accuracy === 'number' ? v.accuracy : 0,
		charWpm: typeof v.charWpm === 'number' ? v.charWpm : 0,
		effectiveWpm: typeof v.effectiveWpm === 'number' ? v.effectiveWpm : 0
	};
}

export async function saveSession(r: SessionResult): Promise<void> {
	const db = await openDb();
	const tx = db.transaction(SESSIONS_STORE, 'readwrite');
	tx.objectStore(SESSIONS_STORE).add(r);
	await txDone(tx);
	db.close();
}

export async function listSessions(filter?: {
	mode?: SessionResult['mode'];
	since?: number;
}): Promise<SessionResult[]> {
	const db = await openDb();
	const tx = db.transaction(SESSIONS_STORE, 'readonly');
	const raw = await requestToPromise(tx.objectStore(SESSIONS_STORE).getAll());
	db.close();

	const sessions = raw.map(sanitizeSession).filter((s): s is SessionResult => s !== undefined);
	return sessions
		.filter((s) => (filter?.mode ? s.mode === filter.mode : true))
		.filter((s) => (filter?.since !== undefined ? s.startedAt >= filter.since : true))
		.sort((a, b) => a.startedAt - b.startedAt);
}

export async function loadProgress(): Promise<KochProgress> {
	const db = await openDb();
	const tx = db.transaction(PROGRESS_STORE, 'readonly');
	const record = await requestToPromise<StoredProgress | undefined>(
		tx.objectStore(PROGRESS_STORE).get(PROGRESS_KEY)
	);
	db.close();
	return record ? sanitizeProgress(record.value) : createInitialProgress();
}

export async function saveProgress(p: KochProgress): Promise<void> {
	const db = await openDb();
	const tx = db.transaction(PROGRESS_STORE, 'readwrite');
	tx.objectStore(PROGRESS_STORE).put({ key: PROGRESS_KEY, value: p } satisfies StoredProgress);
	await txDone(tx);
	db.close();
}

interface ExportedData {
	version: typeof DB_VERSION;
	exportedAt: number;
	progress: KochProgress;
	sessions: SessionResult[];
}

export async function exportAll(): Promise<string> {
	const [progress, sessions] = await Promise.all([loadProgress(), listSessions()]);
	const data: ExportedData = { version: DB_VERSION, exportedAt: Date.now(), progress, sessions };
	return JSON.stringify(data, null, 2);
}

/** Replaces all stored data with the contents of a JSON export from `exportAll`. */
export async function importAll(json: string): Promise<void> {
	const parsed = JSON.parse(json) as Partial<ExportedData>;
	const progress = sanitizeProgress(parsed.progress);
	const sessions = Array.isArray(parsed.sessions)
		? parsed.sessions.map(sanitizeSession).filter((s): s is SessionResult => s !== undefined)
		: [];

	const db = await openDb();
	const tx = db.transaction([SESSIONS_STORE, PROGRESS_STORE], 'readwrite');
	tx.objectStore(SESSIONS_STORE).clear();
	for (const session of sessions) tx.objectStore(SESSIONS_STORE).add(session);
	tx.objectStore(PROGRESS_STORE).put({ key: PROGRESS_KEY, value: progress } satisfies StoredProgress);
	await txDone(tx);
	db.close();
}

export async function clearAll(): Promise<void> {
	const db = await openDb();
	const tx = db.transaction([SESSIONS_STORE, PROGRESS_STORE], 'readwrite');
	tx.objectStore(SESSIONS_STORE).clear();
	tx.objectStore(PROGRESS_STORE).clear();
	await txDone(tx);
	db.close();
}
