import { describe, expect, it } from 'vitest';
import { patternToText } from './decode';
import { textToPattern } from './encode';
import { ABBREVIATIONS, Q_CODES } from './qcodes';

describe('qcodes', () => {
	it('has no duplicate codes within or across the two lists', () => {
		const codes = [...Q_CODES, ...ABBREVIATIONS].map((q) => q.code);
		expect(new Set(codes).size).toBe(codes.length);
	});

	it('every code is encodable and round-trips through the Morse table', () => {
		for (const { code } of [...Q_CODES, ...ABBREVIATIONS]) {
			const pattern = textToPattern(code);
			expect(patternToText(pattern)).toBe(code);
		}
	});

	it('every entry has a non-empty meaning', () => {
		for (const { meaning } of [...Q_CODES, ...ABBREVIATIONS]) {
			expect(meaning.length).toBeGreaterThan(0);
		}
	});
});
