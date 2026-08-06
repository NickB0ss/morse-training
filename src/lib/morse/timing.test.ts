import { describe, it, expect } from 'vitest';
import {
	clampSpeed,
	durationsFor,
	parisWordMs,
	unitMsFor,
	wpmFromUnitMs,
	MAX_CHAR_WPM,
	MIN_CHAR_WPM,
	PARIS_UNITS
} from './timing';

describe('unit length', () => {
	it('follows 1200 / wpm', () => {
		expect(unitMsFor(20)).toBe(60);
		expect(unitMsFor(15)).toBe(80);
		expect(unitMsFor(25)).toBe(48);
		expect(unitMsFor(30)).toBe(40);
		expect(unitMsFor(18)).toBeCloseTo(66.667, 3);
	});

	it('round-trips through wpmFromUnitMs', () => {
		for (const wpm of [5, 13, 15, 18, 20, 25, 40]) {
			expect(wpmFromUnitMs(unitMsFor(wpm))).toBeCloseTo(wpm, 10);
		}
	});

	it('rejects speeds that are not positive numbers', () => {
		expect(() => unitMsFor(0)).toThrow(RangeError);
		expect(() => unitMsFor(-5)).toThrow(RangeError);
		expect(() => unitMsFor(Number.NaN)).toThrow(RangeError);
		expect(() => unitMsFor(Number.POSITIVE_INFINITY)).toThrow(RangeError);
	});
});

describe('durations without Farnsworth', () => {
	it('gives the textbook 1/3/1/3/7 units', () => {
		const d = durationsFor({ charWpm: 20, effectiveWpm: 20 });
		expect(d.unitMs).toBe(60);
		expect(d.ditMs).toBe(60);
		expect(d.dahMs).toBe(180);
		expect(d.elementGapMs).toBe(60);
		expect(d.charGapMs).toBe(180);
		expect(d.wordGapMs).toBe(420);
	});

	it('collapses back to 3u and 7u whenever effective equals character speed', () => {
		// The invariant from MORSE-REFERENCE §3: if this drifts, Farnsworth is wrong.
		for (const wpm of [15, 18, 20, 22, 25, 30, 40]) {
			const d = durationsFor({ charWpm: wpm, effectiveWpm: wpm });
			expect(d.charGapMs).toBeCloseTo(3 * d.unitMs, 10);
			expect(d.wordGapMs).toBeCloseTo(7 * d.unitMs, 10);
		}
	});

	it('never stretches gaps when effective speed is above character speed', () => {
		const d = durationsFor({ charWpm: 20, effectiveWpm: 35 });
		expect(d.charGapMs).toBeCloseTo(180, 10);
		expect(d.wordGapMs).toBeCloseTo(420, 10);
	});
});

describe('Farnsworth', () => {
	it('matches the worked example: 20 WPM characters at 10 WPM effective', () => {
		// MORSE-REFERENCE §3: ta = 4.14 s -> 654 ms / 1526 ms.
		const d = durationsFor({ charWpm: 20, effectiveWpm: 10 });
		expect(d.ditMs).toBe(60);
		expect(d.dahMs).toBe(180);
		expect(d.elementGapMs).toBe(60);
		expect(d.charGapMs).toBeCloseTo(653.7, 1);
		expect(d.wordGapMs).toBeCloseTo(1525.3, 1);
	});

	it('leaves the character itself untouched', () => {
		const fast = durationsFor({ charWpm: 20, effectiveWpm: 20 });
		const slow = durationsFor({ charWpm: 20, effectiveWpm: 8 });
		expect(slow.ditMs).toBe(fast.ditMs);
		expect(slow.dahMs).toBe(fast.dahMs);
		expect(slow.elementGapMs).toBe(fast.elementGapMs);
	});

	it('keeps the 3:7 proportion between the stretched gaps', () => {
		const d = durationsFor({ charWpm: 25, effectiveWpm: 9 });
		expect(d.wordGapMs / d.charGapMs).toBeCloseTo(7 / 3, 10);
	});

	it('lands PARIS on exactly the requested effective speed', () => {
		for (const [charWpm, effectiveWpm] of [
			[20, 20],
			[20, 10],
			[25, 12],
			[18, 5],
			[30, 7]
		]) {
			expect(parisWordMs({ charWpm, effectiveWpm })).toBeCloseTo(60000 / effectiveWpm, 6);
		}
	});

	it('spends exactly 50 units on PARIS when there is no Farnsworth', () => {
		const speed = { charWpm: 20, effectiveWpm: 20 };
		expect(parisWordMs(speed)).toBeCloseTo(PARIS_UNITS * unitMsFor(speed.charWpm), 10);
	});
});

describe('clampSpeed', () => {
	it('holds character speed inside the allowed range', () => {
		expect(clampSpeed({ charWpm: 5, effectiveWpm: 5 }).charWpm).toBe(MIN_CHAR_WPM);
		expect(clampSpeed({ charWpm: 999, effectiveWpm: 20 }).charWpm).toBe(MAX_CHAR_WPM);
	});

	it('never lets effective speed exceed character speed', () => {
		expect(clampSpeed({ charWpm: 20, effectiveWpm: 40 })).toEqual({
			charWpm: 20,
			effectiveWpm: 20
		});
	});

	it('leaves a valid setting alone', () => {
		const speed = { charWpm: 20, effectiveWpm: 12 };
		expect(clampSpeed(speed)).toEqual(speed);
	});
});
