/**
 * Alignment and scoring for a drill session.
 *
 * `alignAttempts` is the detail that makes or breaks `/copy`: comparing sent
 * and typed text position by position turns a single dropped letter into
 * wrong-for-the-rest-of-the-string, and the accuracy stat becomes garbage.
 */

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
