import { describe, it, expect } from 'vitest';
import { alignAttempts, scoreSession, type SessionMeta } from './session';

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
