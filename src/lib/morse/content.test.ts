import { describe, it, expect } from 'vitest';
import { randomChars, randomGroups } from './content';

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
