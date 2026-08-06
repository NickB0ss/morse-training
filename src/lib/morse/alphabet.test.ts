import { describe, it, expect } from 'vitest';
import {
	CHARACTERS,
	CHAR_TO_PATTERN,
	KOCH_ORDER,
	charOf,
	elementsOf,
	patternOf
} from './alphabet';

describe('alphabet', () => {
	it('only uses dots and dashes in patterns', () => {
		for (const c of CHARACTERS) {
			expect(c.pattern, `${c.char} has an empty pattern`).not.toBe('');
			expect(c.pattern, `${c.char} has an invalid pattern`).toMatch(/^[.-]+$/);
		}
	});

	it('has no duplicate characters', () => {
		const chars = CHARACTERS.map((c) => c.char);
		expect(new Set(chars).size).toBe(chars.length);
	});

	it('maps every letter and digit to a unique pattern', () => {
		const printable = CHARACTERS.filter((c) => c.kind === 'letter' || c.kind === 'digit');
		const patterns = printable.map((c) => c.pattern);
		expect(new Set(patterns).size).toBe(patterns.length);
		expect(printable).toHaveLength(36);
	});

	it('resolves patterns shared with prosigns to the printable character', () => {
		// '+' and <AR> are both '.-.-.'; the printable one must win.
		expect(charOf('.-.-.')).toBe('+');
		expect(charOf('-...-')).toBe('=');
		// The prosign is still reachable by name.
		expect(patternOf('<AR>')).toBe('.-.-.');
	});

	it('looks up characters case-insensitively', () => {
		expect(patternOf('a')).toBe('.-');
		expect(patternOf('A')).toBe('.-');
		expect(patternOf('ç')).toBeUndefined();
	});

	it('round-trips every non-prosign character through its pattern', () => {
		for (const c of CHARACTERS) {
			if (c.kind === 'prosign') continue;
			expect(charOf(c.pattern), `${c.char} did not round-trip`).toBe(c.char);
		}
	});

	it('expands a character into elements', () => {
		expect(elementsOf('A')).toEqual(['dit', 'dah']);
		expect(elementsOf('M')).toEqual(['dah', 'dah']);
		expect(elementsOf('.')).toHaveLength(6);
		expect(elementsOf('ç')).toBeUndefined();
	});

	it('has a Koch order of 40 known, non-repeating characters', () => {
		expect(KOCH_ORDER).toHaveLength(40);
		expect(new Set(KOCH_ORDER).size).toBe(KOCH_ORDER.length);
		for (const char of KOCH_ORDER) {
			expect(CHAR_TO_PATTERN.has(char), `${char} is not in the table`).toBe(true);
		}
	});
});
