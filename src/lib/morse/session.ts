/**
 * Alignment and scoring for a drill session.
 *
 * `alignAttempts` is the detail that makes or breaks `/copy`: comparing sent
 * and typed text position by position turns a single dropped letter into
 * wrong-for-the-rest-of-the-string, and the accuracy stat becomes garbage.
 */

import { KOCH_ORDER } from './alphabet';
import type { SpeedSettings } from './timing';

export interface Attempt {
	/** `''` when the user typed a character that was not sent (insertion). */
	expected: string;
	/** `''` when a sent character was never typed (omission). */
	actual: string;
	correct: boolean;
	/** Time between the character being sent and the response. 0 when not measured. */
	responseMs: number;
	/** When the attempt happened, relative to session start. 0 when not measured. */
	atMs: number;
}

export interface SessionResult {
	mode: 'learn' | 'copy' | 'send';
	startedAt: number;
	durationMs: number;
	attempts: readonly Attempt[];
	accuracy: number;
	charWpm: number;
	effectiveWpm: number;
}

/**
 * Everything `scoreSession` needs that cannot be derived from `Attempt[]`
 * alone. Deviates from the flat `scoreSession(attempts)` sketched in
 * MODULES.md: mode, timing and speed are session-level facts, not something
 * that can be recovered from a list of character comparisons.
 */
export interface SessionMeta {
	mode: SessionResult['mode'];
	startedAt: number;
	durationMs: number;
	speed: SpeedSettings;
}

/**
 * Aligns `sent` against `typed` with Levenshtein edit distance, so a single
 * omission or extra keystroke does not desynchronize every attempt after it.
 *
 * `responseMs` and `atMs` come back as 0: a pure string alignment has no
 * timing information. Block-mode `/copy` (fase 1) has none to give it; a
 * future live mode that times each keystroke can patch its own attempts.
 */
export function alignAttempts(sent: string, typed: string): Attempt[] {
	const m = sent.length;
	const n = typed.length;

	// dp[i][j] = edit distance between sent[0..i) and typed[0..j).
	const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
	for (let i = 0; i <= m; i++) dp[i][0] = i;
	for (let j = 0; j <= n; j++) dp[0][j] = j;
	for (let i = 1; i <= m; i++) {
		for (let j = 1; j <= n; j++) {
			dp[i][j] =
				sent[i - 1] === typed[j - 1]
					? dp[i - 1][j - 1]
					: 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
		}
	}

	const attempts: Attempt[] = [];
	let i = m;
	let j = n;
	const push = (expected: string, actual: string) =>
		attempts.push({ expected, actual, correct: expected === actual, responseMs: 0, atMs: 0 });

	while (i > 0 || j > 0) {
		if (i > 0 && j > 0 && sent[i - 1] === typed[j - 1]) {
			push(sent[i - 1], typed[j - 1]);
			i--;
			j--;
		} else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
			push(sent[i - 1], typed[j - 1]); // substitution
			i--;
			j--;
		} else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
			push(sent[i - 1], ''); // omission
			i--;
		} else {
			push('', typed[j - 1]); // insertion
			j--;
		}
	}

	return attempts.reverse();
}

/** Turns aligned attempts plus session facts into a scored result. */
export function scoreSession(attempts: readonly Attempt[], meta: SessionMeta): SessionResult {
	const correct = attempts.filter((a) => a.correct).length;
	const accuracy = attempts.length === 0 ? 1 : correct / attempts.length;

	return {
		mode: meta.mode,
		startedAt: meta.startedAt,
		durationMs: meta.durationMs,
		attempts,
		accuracy,
		charWpm: meta.speed.charWpm,
		effectiveWpm: meta.speed.effectiveWpm
	};
}

/**
 * Koch method progression (RF-2.x). Per-character stats match the
 * MODULES.md contract exactly (`correct`, `wrong`, `confusedWith`); the
 * rolling window that RF-2.5's "≥ 90% in the last 50 responses with the new
 * character" needs lives outside `CharStats` instead of inside it — a
 * per-character window history for all 40 characters would dwarf the stats
 * it is meant to support, and only the *current* character's window ever
 * matters for unlocking.
 */
export interface CharStats {
	correct: number;
	wrong: number;
	confusedWith: Record<string, number>;
}

export interface KochProgress {
	/** How many characters of `KOCH_ORDER` are in the active set (dominated + current). */
	unlockedCount: number;
	perChar: Record<string, CharStats>;
	currentChar: string;
	/** Outcomes for `currentChar`, oldest first, since it became current. Bounded to `UNLOCK_WINDOW`. */
	recentCurrent: readonly boolean[];
}

/** RF-2.5: window size for the unlock check. */
export const UNLOCK_WINDOW = 50;
/** RF-2.5: accuracy threshold within that window. */
export const UNLOCK_THRESHOLD = 0.9;

/** Koch starts two characters in at once — a single new character has nothing to contrast it against. */
const INITIAL_UNLOCKED = 2;

export function createInitialProgress(): KochProgress {
	return {
		unlockedCount: INITIAL_UNLOCKED,
		perChar: {},
		currentChar: KOCH_ORDER[INITIAL_UNLOCKED - 1],
		recentCurrent: []
	};
}

/** The characters a drill is allowed to draw from: dominated + the one in training. */
export function activeChars(progress: KochProgress): string[] {
	return KOCH_ORDER.slice(0, progress.unlockedCount);
}

/** Characters considered dominated — everything below the one currently in training. */
export function dominatedChars(progress: KochProgress): string[] {
	return KOCH_ORDER.slice(0, progress.unlockedCount - 1);
}

function statsFor(progress: KochProgress, char: string): CharStats {
	return progress.perChar[char] ?? { correct: 0, wrong: 0, confusedWith: {} };
}

/**
 * Records one drill response against `expected` and returns updated
 * progress. Pure — callers own persistence. `actual === ''` (no response
 * before timeout) still counts as wrong but is not logged as a confusion.
 */
export function recordAttempt(
	progress: KochProgress,
	expected: string,
	actual: string
): KochProgress {
	const correct = expected === actual;
	const prev = statsFor(progress, expected);
	const confusedWith = { ...prev.confusedWith };
	if (!correct && actual) confusedWith[actual] = (confusedWith[actual] ?? 0) + 1;

	const perChar = {
		...progress.perChar,
		[expected]: {
			correct: prev.correct + (correct ? 1 : 0),
			wrong: prev.wrong + (correct ? 0 : 1),
			confusedWith
		}
	};

	const recentCurrent =
		expected === progress.currentChar
			? [...progress.recentCurrent, correct].slice(-UNLOCK_WINDOW)
			: progress.recentCurrent;

	return { ...progress, perChar, recentCurrent };
}

/** RF-2.5: true once the last `window` responses to the current character clear the threshold. */
export function shouldUnlockNext(progress: KochProgress, window = UNLOCK_WINDOW): boolean {
	if (progress.unlockedCount >= KOCH_ORDER.length) return false;
	if (progress.recentCurrent.length < window) return false;
	const recent = progress.recentCurrent.slice(-window);
	const correct = recent.filter(Boolean).length;
	return correct / recent.length >= UNLOCK_THRESHOLD;
}

/** Advances Koch progression to the next character, resetting the unlock window. */
export function unlockNext(progress: KochProgress): KochProgress {
	if (progress.unlockedCount >= KOCH_ORDER.length) return progress;
	const unlockedCount = progress.unlockedCount + 1;
	return {
		...progress,
		unlockedCount,
		currentChar: KOCH_ORDER[unlockedCount - 1],
		recentCurrent: []
	};
}

/**
 * RF-2.1: picks the next drill character, biased toward the character in
 * training and toward characters with a worse track record.
 */
export function nextDrillChar(progress: KochProgress, rng: () => number = Math.random): string {
	const active = activeChars(progress);
	const weights = active.map((char) => {
		if (char === progress.currentChar) return 3;
		const stats = progress.perChar[char];
		const total = stats ? stats.correct + stats.wrong : 0;
		const errorRate = total === 0 ? 0 : stats!.wrong / total;
		return 1 + errorRate * 2;
	});

	const total = weights.reduce((a, b) => a + b, 0);
	let x = rng() * total;
	for (let i = 0; i < active.length; i++) {
		x -= weights[i];
		if (x <= 0) return active[i];
	}
	return active[active.length - 1];
}

/** RF-1.2: total time practiced, summed across every recorded session. */
export function totalPracticeMs(sessions: readonly SessionResult[]): number {
	return sessions.reduce((sum, s) => sum + s.durationMs, 0);
}

function dayKey(ms: number): string {
	return new Date(ms).toISOString().slice(0, 10);
}

/**
 * RF-1.2: consecutive days with at least one session, counting back from
 * today. A day without a session yet still extends yesterday's streak (the
 * day isn't over), but a day skipped entirely breaks it. Day boundaries are
 * UTC (`toISOString`) rather than local time, so this is deterministic
 * regardless of the caller's timezone.
 */
export function computeStreakDays(sessions: readonly SessionResult[], now: number = Date.now()): number {
	if (sessions.length === 0) return 0;
	const days = new Set(sessions.map((s) => dayKey(s.startedAt)));
	const oneDayMs = 24 * 60 * 60 * 1000;

	let cursor = now;
	if (!days.has(dayKey(cursor))) cursor -= oneDayMs;
	if (!days.has(dayKey(cursor))) return 0;

	let streak = 0;
	while (days.has(dayKey(cursor))) {
		streak++;
		cursor -= oneDayMs;
	}
	return streak;
}

/**
 * RF-1.5: what the dashboard's "Continuar treino" button should point to.
 * Read top to bottom as a priority chain — each condition assumes the ones
 * above it already failed.
 */
export function recommendNextMode(
	progress: KochProgress,
	speed: SpeedSettings
): SessionResult['mode'] {
	const stats = progress.perChar[progress.currentChar];
	const total = stats ? stats.correct + stats.wrong : 0;
	const accuracy = total === 0 ? 0 : stats!.correct / total;

	if (accuracy < UNLOCK_THRESHOLD) return 'learn';
	if (speed.effectiveWpm < speed.charWpm) return 'copy';
	if (progress.unlockedCount >= KOCH_ORDER.length) return 'send';
	return 'learn';
}
