import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { indexedDB } from 'fake-indexeddb';
import { createInitialProgress, recordAttempt, type SessionResult } from '../../morse/session';
import {
	clearAll,
	exportAll,
	importAll,
	listSessions,
	loadProgress,
	saveProgress,
	saveSession,
	sanitizeProgress
} from './history';

const SESSION: SessionResult = {
	mode: 'copy',
	startedAt: 1000,
	durationMs: 5000,
	attempts: [{ expected: 'K', actual: 'K', correct: true, responseMs: 0, atMs: 0 }],
	accuracy: 1,
	charWpm: 20,
	effectiveWpm: 12
};

beforeEach(async () => {
	// fake-indexeddb keeps state per-database across tests; start each test clean.
	indexedDB.deleteDatabase('morse-training');
});

describe('history: sessions', () => {
	it('round-trips a saved session through listSessions', async () => {
		await saveSession(SESSION);
		const sessions = await listSessions();
		expect(sessions).toHaveLength(1);
		expect(sessions[0]).toMatchObject({ mode: 'copy', startedAt: 1000, accuracy: 1 });
	});

	it('orders sessions by startedAt', async () => {
		await saveSession({ ...SESSION, startedAt: 3000 });
		await saveSession({ ...SESSION, startedAt: 1000 });
		await saveSession({ ...SESSION, startedAt: 2000 });
		const sessions = await listSessions();
		expect(sessions.map((s) => s.startedAt)).toEqual([1000, 2000, 3000]);
	});

	it('filters by mode and since', async () => {
		await saveSession({ ...SESSION, mode: 'copy', startedAt: 1000 });
		await saveSession({ ...SESSION, mode: 'learn', startedAt: 2000 });
		await saveSession({ ...SESSION, mode: 'copy', startedAt: 3000 });

		expect(await listSessions({ mode: 'learn' })).toHaveLength(1);
		expect(await listSessions({ since: 2000 })).toHaveLength(2);
		expect(await listSessions({ mode: 'copy', since: 2000 })).toHaveLength(1);
	});
});

describe('history: progress', () => {
	it('returns the initial progress when nothing was ever saved', async () => {
		const progress = await loadProgress();
		expect(progress).toEqual(createInitialProgress());
	});

	it('round-trips saved progress', async () => {
		let progress = createInitialProgress();
		progress = recordAttempt(progress, progress.currentChar, progress.currentChar);
		await saveProgress(progress);
		expect(await loadProgress()).toEqual(progress);
	});
});

describe('history: export / import', () => {
	it('exports and re-imports sessions and progress identically', async () => {
		await saveSession(SESSION);
		let progress = createInitialProgress();
		progress = recordAttempt(progress, progress.currentChar, 'Z');
		await saveProgress(progress);

		const json = await exportAll();
		await clearAll();
		expect(await listSessions()).toEqual([]);

		await importAll(json);
		expect(await listSessions()).toHaveLength(1);
		expect(await loadProgress()).toEqual(progress);
	});

	it('clearAll empties both stores', async () => {
		await saveSession(SESSION);
		await saveProgress(createInitialProgress());
		await clearAll();
		expect(await listSessions()).toEqual([]);
		expect(await loadProgress()).toEqual(createInitialProgress());
	});
});

describe('history: schema migration (sanitizeProgress)', () => {
	it('falls back to the initial progress for null or non-object input', () => {
		expect(sanitizeProgress(null)).toEqual(createInitialProgress());
		expect(sanitizeProgress(undefined)).toEqual(createInitialProgress());
		expect(sanitizeProgress('garbage')).toEqual(createInitialProgress());
	});

	it('backfills a record from before `recentCurrent` existed', () => {
		// Shape a hypothetical pre-fase-4-window record could have had:
		// unlockedCount/perChar/currentChar, no recentCurrent field at all.
		const legacy = { unlockedCount: 5, perChar: { K: { correct: 3, wrong: 1 } }, currentChar: 'M' };
		const migrated = sanitizeProgress(legacy);
		expect(migrated.recentCurrent).toEqual([]);
		expect(migrated.unlockedCount).toBe(5);
		expect(migrated.currentChar).toBe('M');
	});

	it('backfills confusedWith missing from an older CharStats shape', () => {
		const legacy = { unlockedCount: 2, perChar: { K: { correct: 1, wrong: 0 } }, currentChar: 'M' };
		const migrated = sanitizeProgress(legacy);
		expect(migrated.perChar.K).toEqual({ correct: 1, wrong: 0, confusedWith: {} });
	});

	it('drops a malformed session on import instead of throwing', async () => {
		const json = JSON.stringify({
			version: 1,
			exportedAt: Date.now(),
			progress: createInitialProgress(),
			sessions: [SESSION, { mode: 'not-a-mode', garbage: true }]
		});
		await importAll(json);
		expect(await listSessions()).toHaveLength(1);
	});
});
