import { describe, it, expect } from 'vitest';
import { analyzeFist } from './analysis';
import type { KeyedElement } from './keyer';
import { durationsFor, type SpeedSettings } from './timing';

const SPEED: SpeedSettings = { charWpm: 20, effectiveWpm: 20 }; // no Farnsworth: 1u/3u/7u
const D = durationsFor(SPEED);

let cursor = 0;
function el(element: KeyedElement['element'], durMs: number, gapBeforeMs: number): KeyedElement {
	cursor += gapBeforeMs;
	const startMs = cursor;
	cursor += durMs;
	return { element, durMs, gapBeforeMs, startMs };
}

describe('analyzeFist', () => {
	it('throws on an empty fist', () => {
		expect(() => analyzeFist([])).toThrow(RangeError);
	});

	it('does not blow up on a zero-duration element (e.g. a synthetic click/bounce)', () => {
		cursor = 0;
		// A degenerate 0ms "dit" (down/up sharing a timestamp) used to make the
		// fist's own implied unit collapse to 0, and wpmFromUnitMs(0) throws —
		// crashing the whole page on input that a flaky input source can produce.
		const elements = [el('dit', 0, 0), el('dit', D.ditMs, D.elementGapMs)];
		expect(() => analyzeFist(elements)).not.toThrow();
		const result = analyzeFist(elements);
		expect(result.estimatedWpm).toBeCloseTo(SPEED.charWpm, 5);
	});

	it('scores a textbook-perfect fist at 100 with no diagnostics', () => {
		cursor = 0;
		const elements = [
			el('dit', D.ditMs, 0),
			el('dit', D.ditMs, D.elementGapMs),
			el('dah', D.dahMs, D.charGapMs),
			el('dah', D.dahMs, D.elementGapMs)
		];
		const result = analyzeFist(elements, SPEED);
		expect(result.consistencyScore).toBeCloseTo(100, 5);
		expect(result.diagnostics).toEqual([]);
		expect(result.dahDitRatio).toBeCloseTo(3.0, 5);
	});

	it('flags short dahs with the exact ratio, matching the SPEC example', () => {
		cursor = 0;
		const shortDah = D.ditMs * 2.3; // 2.3:1 instead of 3:1
		const elements = [
			el('dit', D.ditMs, 0),
			el('dit', D.ditMs, D.elementGapMs),
			el('dah', shortDah, D.charGapMs),
			el('dah', shortDah, D.elementGapMs)
		];
		const result = analyzeFist(elements, SPEED);
		expect(result.dahDitRatio).toBeCloseTo(2.3, 5);
		expect(result.diagnostics).toContainEqual({
			severity: 'warn',
			metric: 'dahDitRatio',
			message: 'seus dahs estão curtos: 2.3:1 em vez de 3:1'
		});
	});

	it('flags long dahs', () => {
		cursor = 0;
		const longDah = D.ditMs * 3.6;
		const elements = [
			el('dit', D.ditMs, 0),
			el('dit', D.ditMs, D.elementGapMs),
			el('dah', longDah, D.charGapMs),
			el('dah', longDah, D.elementGapMs)
		];
		const result = analyzeFist(elements, SPEED);
		expect(result.dahDitRatio).toBeCloseTo(3.6, 5);
		expect(result.diagnostics).toContainEqual({
			severity: 'warn',
			metric: 'dahDitRatio',
			message: 'seus dahs estão longos: 3.6:1 em vez de 3:1'
		});
	});

	it('flags irregular dit duration', () => {
		cursor = 0;
		const elements = [
			el('dit', D.ditMs - 20, 0),
			el('dit', D.ditMs + 20, D.elementGapMs),
			el('dit', D.ditMs - 20, D.elementGapMs),
			el('dit', D.ditMs + 20, D.elementGapMs)
		];
		const result = analyzeFist(elements, SPEED);
		expect(result.diagnostics).toContainEqual(
			expect.objectContaining({ metric: 'dit.stdDev' })
		);
	});

	it('flags char gaps that run too tight', () => {
		cursor = 0;
		// Must stay above the element/char midpoint (2u = 120ms here) to still be
		// bucketed as a char gap at all, so 0.72 of ideal rather than 0.6.
		const tightGap = D.charGapMs * 0.72;
		const elements = [
			el('dit', D.ditMs, 0),
			el('dit', D.ditMs, D.elementGapMs),
			el('dit', D.ditMs, tightGap),
			el('dit', D.ditMs, D.elementGapMs)
		];
		const result = analyzeFist(elements, SPEED);
		expect(result.charGap.ratioToIdeal).toBeCloseTo(0.72, 5);
		expect(result.diagnostics).toContainEqual(
			expect.objectContaining({
				metric: 'charGap.ratioToIdeal',
				message: 'pouco espaço entre caracteres: as letras se fundem'
			})
		);
	});

	it('flags char gaps that run too loose', () => {
		cursor = 0;
		const looseGap = D.charGapMs * 1.55; // still below the char/word midpoint (5u)
		const elements = [
			el('dit', D.ditMs, 0),
			el('dit', D.ditMs, D.elementGapMs),
			el('dit', D.ditMs, looseGap),
			el('dit', D.ditMs, D.elementGapMs)
		];
		const result = analyzeFist(elements, SPEED);
		expect(result.charGap.ratioToIdeal).toBeCloseTo(1.55, 5);
		expect(result.diagnostics).toContainEqual(
			expect.objectContaining({
				metric: 'charGap.ratioToIdeal',
				message: 'espaço demais entre caracteres — parece pausa de palavra'
			})
		);
	});

	it('renormalizes the score instead of rewarding missing categories', () => {
		cursor = 0;
		// Only dits, all badly off (double the ideal duration -> fully saturated
		// penalty). If the missing dah/gap categories were silently treated as a
		// perfect 0 penalty instead of excluded, this would read ~75, not ~0.
		const elements = [el('dit', D.ditMs * 2, 0)];
		const result = analyzeFist(elements, SPEED);
		expect(result.dit.count).toBe(1);
		expect(result.dah.count).toBe(0);
		expect(result.consistencyScore).toBeCloseTo(0, 5);
	});

	it('defaults dahDitRatio to 3.0 when one side has no data', () => {
		cursor = 0;
		const elements = [el('dit', D.ditMs, 0)];
		const result = analyzeFist(elements, SPEED);
		expect(result.dahDitRatio).toBe(3.0);
	});

	it('estimates speed from the fist itself when none is given', () => {
		cursor = 0;
		// A self-consistent fist at a much slower unit than SPEED: dits at 100ms,
		// dahs at exactly 3x, gaps at exactly 1x/3x. Scored against itself, not
		// against a fixed WPM target, so it should still read as ~perfect.
		const unitMs = 100;
		const elements = [
			el('dit', unitMs, 0),
			el('dit', unitMs, unitMs),
			el('dah', unitMs * 3, unitMs * 3),
			el('dah', unitMs * 3, unitMs)
		];
		const result = analyzeFist(elements);
		expect(result.consistencyScore).toBeCloseTo(100, 5);
		expect(result.estimatedWpm).toBeCloseTo(1200 / unitMs, 5);
	});
});
