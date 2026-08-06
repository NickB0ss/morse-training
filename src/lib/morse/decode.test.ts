import { describe, it, expect } from 'vitest';
import { CHARACTERS } from './alphabet';
import { patternToText, UNKNOWN_CHAR } from './decode';
import { textToPattern } from './encode';

describe('patternToText', () => {
	it('decodes characters separated by spaces', () => {
		expect(patternToText('.... ..')).toBe('HI');
		expect(patternToText('... --- ...')).toBe('SOS');
	});

	it('decodes words separated by a slash', () => {
		expect(patternToText('.... .. / --- --')).toBe('HI OM');
		expect(patternToText('-.-. --.- / -.. . / .--. -.-- ..--- .- -... -.-.')).toBe('CQ DE PY2ABC');
	});

	it('also accepts a wide gap as a word break', () => {
		expect(patternToText('.... ..')).toBe('HI');
		expect(patternToText('....  ..')).toBe('H I');
		expect(patternToText('....   ..')).toBe('H I');
	});

	it('tolerates sloppy spacing and unicode dots and dashes', () => {
		expect(patternToText('   ....   ')).toBe('H');
		expect(patternToText('····  ··')).toBe('H I');
		expect(patternToText('—— ——')).toBe('MM');
	});

	it('is empty for empty input', () => {
		expect(patternToText('')).toBe('');
		expect(patternToText('   ')).toBe('');
	});

	it('marks a group that is not in the table', () => {
		expect(patternToText('.... ......... ..')).toBe(`H${UNKNOWN_CHAR}I`);
	});
});

describe('round-trip', () => {
	it('survives text -> pattern -> text for every printable character', () => {
		for (const c of CHARACTERS) {
			if (c.kind === 'prosign') continue;
			expect(patternToText(textToPattern(c.char)), `${c.char} did not round-trip`).toBe(c.char);
		}
	});

	it('survives text -> pattern -> text for the whole alphabet at once', () => {
		const text = CHARACTERS.filter((c) => c.kind !== 'prosign')
			.map((c) => c.char)
			.join('');
		expect(patternToText(textToPattern(text))).toBe(text);
	});

	it('survives multi-word text', () => {
		for (const text of [
			'CQ CQ CQ DE PY2ABC K',
			'HELLO WORLD',
			'UR RST 599 599',
			'QTH SAO PAULO',
			'HW? = 73 ES TU'
		]) {
			expect(patternToText(textToPattern(text))).toBe(text);
		}
	});

	it('survives random text drawn from the table', () => {
		const pool = CHARACTERS.filter((c) => c.kind !== 'prosign').map((c) => c.char);
		// Fixed sequence instead of Math.random: a failing case must be reproducible.
		let seed = 12345;
		const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
		for (let i = 0; i < 200; i++) {
			const length = 1 + Math.floor(next() * 12);
			const text = Array.from({ length }, () => pool[Math.floor(next() * pool.length)]).join('');
			expect(patternToText(textToPattern(text)), `"${text}" did not round-trip`).toBe(text);
		}
	});

	it('resolves a prosign to the punctuation that shares its pattern', () => {
		// Documented and expected: the pattern alone cannot tell <AR> from '+',
		// and the printable character always wins (see alphabet.ts).
		expect(patternToText(textToPattern('<AR>'))).toBe('+');
		expect(patternToText(textToPattern('<BT>'))).toBe('=');
		// A prosign with a pattern of its own does come back as itself.
		expect(patternToText(textToPattern('<SK>'))).toBe('<SK>');
	});
});
