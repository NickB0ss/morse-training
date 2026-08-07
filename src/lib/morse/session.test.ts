import { describe, it, expect } from 'vitest';
import { KOCH_ORDER } from './alphabet';
import {
	alignAttempts,
	activeChars,
	computeStreakDays,
	createInitialProgress,
	dominatedChars,
	nextDrillChar,
	recommendNextMode,
	recordAttempt,
	scoreSession,
	shouldUnlockNext,
	totalPracticeMs,
	unlockNext,
	UNLOCK_WINDOW,
	type KochProgress,
	type SessionMeta,
	type SessionResult
} from './session';

const META: SessionMeta = {
	mode: 'copy',
	startedAt: 1000,
	durationMs: 5000,
	speed: { charWpm: 20, effectiveWpm: 12 }
};

describe('alignAttempts', () => {
	it('marks an exact match as all correct', () => {
		const attempts = alignAttempts('HELLO', 'HELLO');
		expect(attempts.every((a) => a.correct)).toBe(true);
		expect(attempts.map((a) => a.actual).join('')).toBe('HELLO');
	});

	it('does not desync the rest of the string after a single omission', () => {
		const attempts = alignAttempts('HELLO', 'HELO');
		expect(attempts.map((a) => a.expected).join('')).toBe('HELLO');
		// Exactly one omission (an attempt with actual === ''), everything else correct.
		const omissions = attempts.filter((a) => a.actual === '');
		expect(omissions).toHaveLength(1);
		expect(attempts.filter((a) => !a.correct)).toHaveLength(1);
	});

	it('does not desync the rest of the string after a single insertion', () => {
		const attempts = alignAttempts('HELLO', 'HELLXO');
		const insertions = attempts.filter((a) => a.expected === '');
		expect(insertions).toHaveLength(1);
		expect(attempts.filter((a) => !a.correct)).toHaveLength(1);
	});

	it('marks a substitution as one wrong attempt, not two', () => {
		const attempts = alignAttempts('HELLO', 'HXLLO');
		expect(attempts.filter((a) => !a.correct)).toHaveLength(1);
		const wrong = attempts.find((a) => !a.correct)!;
		expect(wrong).toMatchObject({ expected: 'E', actual: 'X' });
	});

	it('handles empty typed input as all omissions', () => {
		const attempts = alignAttempts('HI', '');
		expect(attempts).toHaveLength(2);
		expect(attempts.every((a) => a.actual === '')).toBe(true);
	});

	it('handles empty sent input as all insertions', () => {
		const attempts = alignAttempts('', 'HI');
		expect(attempts).toHaveLength(2);
		expect(attempts.every((a) => a.expected === '')).toBe(true);
	});

	it('is empty for two empty strings', () => {
		expect(alignAttempts('', '')).toEqual([]);
	});
});

describe('scoreSession', () => {
	it('computes accuracy as fraction correct', () => {
		const attempts = alignAttempts('KMRSU', 'KMRSU');
		expect(scoreSession(attempts, META).accuracy).toBe(1);

		const withOneWrong = alignAttempts('KMRSU', 'KMXSU');
		expect(scoreSession(withOneWrong, META).accuracy).toBeCloseTo(4 / 5, 10);
	});

	it('treats an empty attempt list as perfect, not a division by zero', () => {
		expect(scoreSession([], META).accuracy).toBe(1);
	});

	it('carries mode, timing and speed from the given meta', () => {
		const result = scoreSession(alignAttempts('K', 'K'), META);
		expect(result.mode).toBe('copy');
		expect(result.startedAt).toBe(META.startedAt);
		expect(result.durationMs).toBe(META.durationMs);
		expect(result.charWpm).toBe(META.speed.charWpm);
		expect(result.effectiveWpm).toBe(META.speed.effectiveWpm);
	});
});

describe('Koch progression', () => {
	it('starts with the first two Koch characters active, the second one current', () => {
		const progress = createInitialProgress();
		expect(progress.unlockedCount).toBe(2);
		expect(progress.currentChar).toBe(KOCH_ORDER[1]);
		expect(activeChars(progress)).toEqual([KOCH_ORDER[0], KOCH_ORDER[1]]);
		expect(dominatedChars(progress)).toEqual([KOCH_ORDER[0]]);
	});

	it('records correct and wrong attempts per character, with confusions', () => {
		let progress = createInitialProgress();
		const current = progress.currentChar;
		progress = recordAttempt(progress, current, current);
		progress = recordAttempt(progress, current, 'Z');
		expect(progress.perChar[current]).toEqual({
			correct: 1,
			wrong: 1,
			confusedWith: { Z: 1 }
		});
	});

	it('does not unlock before the window fills up', () => {
		let progress = createInitialProgress();
		const current = progress.currentChar;
		for (let i = 0; i < UNLOCK_WINDOW - 1; i++) {
			progress = recordAttempt(progress, current, current);
		}
		expect(shouldUnlockNext(progress)).toBe(false);
	});

	it('unlocks once the window is >= 90% correct', () => {
		let progress = createInitialProgress();
		const current = progress.currentChar;
		for (let i = 0; i < UNLOCK_WINDOW; i++) {
			const correct = i < 45; // 45/50 = 90%
			progress = recordAttempt(progress, current, correct ? current : 'Z');
		}
		expect(shouldUnlockNext(progress)).toBe(true);
	});

	it('does not unlock below the 90% threshold', () => {
		let progress = createInitialProgress();
		const current = progress.currentChar;
		for (let i = 0; i < UNLOCK_WINDOW; i++) {
			const correct = i < 44; // 44/50 = 88%
			progress = recordAttempt(progress, current, correct ? current : 'Z');
		}
		expect(shouldUnlockNext(progress)).toBe(false);
	});

	it('only counts the most recent window, dropping stale responses', () => {
		let progress = createInitialProgress();
		const current = progress.currentChar;
		// 50 wrong, would fail the window on its own...
		for (let i = 0; i < UNLOCK_WINDOW; i++) {
			progress = recordAttempt(progress, current, 'Z');
		}
		// ...then 50 correct, which should be the only ones considered.
		for (let i = 0; i < UNLOCK_WINDOW; i++) {
			progress = recordAttempt(progress, current, current);
		}
		expect(progress.recentCurrent).toHaveLength(UNLOCK_WINDOW);
		expect(shouldUnlockNext(progress)).toBe(true);
	});

	it('unlockNext advances the active set and resets the window', () => {
		let progress = createInitialProgress();
		progress = recordAttempt(progress, progress.currentChar, progress.currentChar);
		progress = unlockNext(progress);
		expect(progress.unlockedCount).toBe(3);
		expect(progress.currentChar).toBe(KOCH_ORDER[2]);
		expect(progress.recentCurrent).toEqual([]);
	});

	it('unlockNext is a no-op once every Koch character is unlocked', () => {
		let progress: KochProgress = {
			unlockedCount: KOCH_ORDER.length,
			perChar: {},
			currentChar: KOCH_ORDER[KOCH_ORDER.length - 1],
			recentCurrent: []
		};
		expect(unlockNext(progress)).toEqual(progress);
		expect(shouldUnlockNext(progress)).toBe(false);
	});

	it('nextDrillChar only ever draws from the active set', () => {
		let progress = createInitialProgress();
		progress = unlockNext(progress);
		progress = unlockNext(progress); // 4 active chars now
		const active = new Set(activeChars(progress));
		const rng = () => 0.5;
		for (let i = 0; i < 20; i++) {
			expect(active.has(nextDrillChar(progress, rng))).toBe(true);
		}
	});

	it('nextDrillChar picks the current character for a low rng draw', () => {
		// active = [K, M], weights = [1, 3] (M is current), total 4: [0, 0.75) -> K, [0.75, 1) -> M.
		const progress = createInitialProgress();
		expect(nextDrillChar(progress, () => 0.9)).toBe(progress.currentChar);
	});

	it('nextDrillChar biases toward characters with a worse track record', () => {
		let progress = createInitialProgress();
		progress = unlockNext(progress); // active: [0,1,2], current = KOCH_ORDER[2]
		const weak = KOCH_ORDER[0];
		progress = recordAttempt(progress, weak, 'Z');
		progress = recordAttempt(progress, weak, 'Z');
		progress = recordAttempt(progress, weak, 'Z');
		// Weight for `weak` (1 + 1*2 = 3) now ties the current character's fixed
		// weight of 3, so picking near the very end of the range should land on
		// `weak` rather than the strong, untouched third character.
		const active = activeChars(progress);
		const strong = active.find((c) => c !== progress.currentChar && c !== weak)!;
		const picks = new Set<string>();
		for (let i = 1; i <= 20; i++) {
			picks.add(nextDrillChar(progress, () => i / 21));
		}
		expect(picks.has(weak)).toBe(true);
		expect(picks.has(strong)).toBe(true);
	});
});

function sessionAt(startedAt: number): SessionResult {
	return {
		mode: 'copy',
		startedAt,
		durationMs: 60_000,
		attempts: [],
		accuracy: 1,
		charWpm: 20,
		effectiveWpm: 12
	};
}

describe('totalPracticeMs', () => {
	it('sums durationMs across sessions', () => {
		expect(totalPracticeMs([sessionAt(0), sessionAt(1)].map((s, i) => ({ ...s, durationMs: (i + 1) * 1000 })))).toBe(
			3000
		);
	});

	it('is 0 for no sessions', () => {
		expect(totalPracticeMs([])).toBe(0);
	});
});

describe('computeStreakDays', () => {
	const DAY = 24 * 60 * 60 * 1000;
	const TODAY = Date.parse('2026-08-07T12:00:00Z');

	it('is 0 with no sessions', () => {
		expect(computeStreakDays([], TODAY)).toBe(0);
	});

	it('is 1 with a single session today', () => {
		expect(computeStreakDays([sessionAt(TODAY)], TODAY)).toBe(1);
	});

	it('counts consecutive days including one practiced yesterday but not yet today', () => {
		const sessions = [sessionAt(TODAY - DAY), sessionAt(TODAY - 2 * DAY)];
		expect(computeStreakDays(sessions, TODAY)).toBe(2);
	});

	it('breaks the streak on a skipped day', () => {
		const sessions = [sessionAt(TODAY), sessionAt(TODAY - 3 * DAY)];
		expect(computeStreakDays(sessions, TODAY)).toBe(1);
	});

	it('is 0 if the last session was more than a day ago', () => {
		expect(computeStreakDays([sessionAt(TODAY - 5 * DAY)], TODAY)).toBe(0);
	});
});

describe('recommendNextMode', () => {
	const FAST: SessionMeta['speed'] = { charWpm: 20, effectiveWpm: 20 };
	const FARNSWORTH: SessionMeta['speed'] = { charWpm: 20, effectiveWpm: 12 };

	it('recommends /learn when the current character is below 90% accuracy', () => {
		let progress = createInitialProgress();
		progress = recordAttempt(progress, progress.currentChar, 'Z');
		expect(recommendNextMode(progress, FAST)).toBe('learn');
	});

	it('recommends /learn when there is no data yet for the current character', () => {
		expect(recommendNextMode(createInitialProgress(), FAST)).toBe('learn');
	});

	it('recommends /copy once accurate but still under Farnsworth spacing', () => {
		let progress = createInitialProgress();
		for (let i = 0; i < 10; i++) {
			progress = recordAttempt(progress, progress.currentChar, progress.currentChar);
		}
		expect(recommendNextMode(progress, FARNSWORTH)).toBe('copy');
	});

	it('recommends /send once accurate, at full speed, and every character unlocked', () => {
		let progress: KochProgress = {
			unlockedCount: KOCH_ORDER.length,
			perChar: { [KOCH_ORDER[KOCH_ORDER.length - 1]]: { correct: 10, wrong: 0, confusedWith: {} } },
			currentChar: KOCH_ORDER[KOCH_ORDER.length - 1],
			recentCurrent: []
		};
		expect(recommendNextMode(progress, FAST)).toBe('send');
	});

	it('falls back to /learn when accurate and at full speed but chars remain', () => {
		let progress = createInitialProgress();
		for (let i = 0; i < 10; i++) {
			progress = recordAttempt(progress, progress.currentChar, progress.currentChar);
		}
		expect(recommendNextMode(progress, FAST)).toBe('learn');
	});
});
