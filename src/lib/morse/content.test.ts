import { describe, it, expect } from 'vitest';
import { callsigns, commonWords, qsoScript, randomChars, randomGroups } from './content';

const CHARSET = ['K', 'M', 'R', 'S'] as const;

describe('randomChars', () => {
	it('generates the requested count', () => {
		expect(randomChars({ charset: CHARSET, count: 20, seed: 1 })).toHaveLength(20);
	});

	it('never uses a character outside the charset', () => {
		const chars = randomChars({ charset: CHARSET, count: 200, seed: 42 });
		for (const c of chars) expect(CHARSET).toContain(c);
	});

	it('is deterministic for a given seed', () => {
		const a = randomChars({ charset: CHARSET, count: 30, seed: 7 });
		const b = randomChars({ charset: CHARSET, count: 30, seed: 7 });
		expect(a).toBe(b);
	});

	it('differs across seeds (overwhelmingly likely for 30 draws from 4 chars)', () => {
		const a = randomChars({ charset: CHARSET, count: 30, seed: 1 });
		const b = randomChars({ charset: CHARSET, count: 30, seed: 2 });
		expect(a).not.toBe(b);
	});

	it('is empty for an empty charset or non-positive count', () => {
		expect(randomChars({ charset: [], count: 10 })).toBe('');
		expect(randomChars({ charset: CHARSET, count: 0 })).toBe('');
	});
});

describe('randomGroups', () => {
	it('chunks into groups of 5 by default, space separated', () => {
		const groups = randomGroups({ charset: CHARSET, count: 12, seed: 3 });
		const parts = groups.split(' ');
		expect(parts).toHaveLength(3);
		expect(parts[0]).toHaveLength(5);
		expect(parts[1]).toHaveLength(5);
		expect(parts[2]).toHaveLength(2); // last group can be short
	});

	it('honors a custom group size', () => {
		const groups = randomGroups({ charset: CHARSET, count: 9, seed: 3, groupSize: 3 });
		expect(groups.split(' ')).toEqual([
			expect.stringMatching(/^.{3}$/),
			expect.stringMatching(/^.{3}$/),
			expect.stringMatching(/^.{3}$/)
		]);
	});

	it('round-trips back to the ungrouped characters', () => {
		const chars = randomChars({ charset: CHARSET, count: 17, seed: 9 });
		const groups = randomGroups({ charset: CHARSET, count: 17, seed: 9 });
		expect(groups.replace(/ /g, '')).toBe(chars);
	});
});

const FULL_ALPHA_DIGITS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'];

describe('commonWords', () => {
	it('never emits a word containing a character outside the charset', () => {
		const set = new Set(['T', 'H', 'E', 'A', 'N', 'D', ' ']);
		const text = commonWords({ charset: [...set], count: 40, seed: 1 });
		for (const word of text.split(' ')) {
			for (const ch of word) expect(set.has(ch)).toBe(true);
		}
	});

	it('is deterministic for a given seed', () => {
		const opts = { charset: FULL_ALPHA_DIGITS, count: 30, seed: 5 };
		expect(commonWords(opts)).toBe(commonWords(opts));
	});

	it('reaches at least the requested character count, rounded up to whole words', () => {
		const text = commonWords({ charset: FULL_ALPHA_DIGITS, count: 10, seed: 2 });
		expect(text.replace(/ /g, '').length).toBeGreaterThanOrEqual(10);
	});

	it('is empty when no word in the pool fits the charset', () => {
		expect(commonWords({ charset: ['K', 'M'], count: 20, seed: 1 })).toBe('');
	});

	it('is empty for a non-positive count', () => {
		expect(commonWords({ charset: FULL_ALPHA_DIGITS, count: 0 })).toBe('');
	});
});

describe('callsigns', () => {
	it('shapes each callsign as letter + digit + 1-3 letters', () => {
		const text = callsigns({ charset: FULL_ALPHA_DIGITS, count: 20, seed: 3 });
		for (const call of text.split(' ')) {
			expect(call).toMatch(/^[A-Z]\d[A-Z]{1,3}$/);
		}
	});

	it('never uses a character outside the charset', () => {
		const charset = ['W', 'A', 'B', '4'];
		const text = callsigns({ charset, count: 20, seed: 6 });
		for (const ch of text.replace(/ /g, '')) expect(charset).toContain(ch);
	});

	it('is deterministic for a given seed', () => {
		const opts = { charset: FULL_ALPHA_DIGITS, count: 15, seed: 9 };
		expect(callsigns(opts)).toBe(callsigns(opts));
	});

	it('is empty without at least one letter and one digit unlocked', () => {
		expect(callsigns({ charset: ['K', 'M', 'R'], count: 20, seed: 1 })).toBe('');
		expect(callsigns({ charset: ['1', '2', '3'], count: 20, seed: 1 })).toBe('');
	});
});

describe('qsoScript', () => {
	it('includes standard Q-code exchange vocabulary with a full charset', () => {
		const text = qsoScript({ seed: 4 });
		const tokens = text.split(' ');
		expect(tokens).toContain('CQ');
		expect(tokens).toContain('DE');
		expect(tokens).toContain('RST');
		expect(tokens).toContain('SK');
	});

	it('is deterministic for a given seed', () => {
		expect(qsoScript({ seed: 11 })).toBe(qsoScript({ seed: 11 }));
	});

	it('never emits a token containing a character outside the charset', () => {
		const charset = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].filter((c) => c !== '7' && c !== '3');
		const text = qsoScript({ charset, seed: 1 });
		for (const tok of text.split(' ').filter(Boolean)) {
			for (const ch of tok) expect(charset).toContain(ch);
		}
	});

	it('is empty without at least one letter and one digit unlocked', () => {
		expect(qsoScript({ charset: ['K', 'M', 'R'], seed: 1 })).toBe('');
	});
});
