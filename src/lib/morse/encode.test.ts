import { describe, it, expect } from 'vitest';
import { CHARACTERS } from './alphabet';
import { encodeChar, encodeText, normalizeText, textToPattern, type Timeline } from './encode';
import { durationsFor, parisWordMs, unitMsFor, type SpeedSettings } from './timing';

const SPEED: SpeedSettings = { charWpm: 20, effectiveWpm: 20 };
const FARNSWORTH: SpeedSettings = { charWpm: 20, effectiveWpm: 10 };

/**
 * Reads a timeline back as a pattern string, using only the durations it can
 * see. This is what a decoder does, so it checks that `encode` produced timing
 * a decoder can actually tell apart.
 */
function timelineToPattern(timeline: Timeline, speed: SpeedSettings): string {
	const d = durationsFor(speed);
	const charVsWord = (d.charGapMs + d.wordGapMs) / 2;
	let out = '';

	for (const event of timeline.events) {
		if (event.on) {
			out += event.durMs < 2 * d.unitMs ? '.' : '-';
		} else if (event.durMs < 2 * d.unitMs) {
			// intra-character gap: nothing to write
		} else {
			out += event.durMs < charVsWord ? ' ' : ' / ';
		}
	}
	return out;
}

describe('normalization', () => {
	it('uppercases, trims and collapses whitespace', () => {
		expect(normalizeText('  hi   om  ')).toBe('HI OM');
		expect(normalizeText('cq\tcq\ncq')).toBe('CQ CQ CQ');
	});

	it('drops unknown characters and reports them', () => {
		const timeline = encodeText('AÇÃO', SPEED);
		expect(timeline.text).toBe('AO');
		expect(timeline.unknown).toEqual(['Ç', 'Ã']);
	});

	it('reads prosigns as a single character', () => {
		expect(normalizeText('bt <ar>')).toBe('BT <AR>');
		expect(encodeText('<AR>', SPEED).chars).toHaveLength(1);
		expect(encodeText('<XX>', SPEED).unknown).toEqual(['<XX>']);
	});
});

describe('textToPattern', () => {
	it('separates characters with a space and words with a slash', () => {
		expect(textToPattern('HI')).toBe('.... ..');
		expect(textToPattern('HI OM')).toBe('.... .. / --- --');
		expect(textToPattern('SOS')).toBe('... --- ...');
	});

	it('ignores leading and trailing space', () => {
		expect(textToPattern('  E  ')).toBe('.');
		expect(textToPattern('')).toBe('');
	});
});

describe('encodeText', () => {
	it('lays HI out as the 13 units of the reference example', () => {
		// MORSE-REFERENCE §1: H . I = 13 units = 780 ms at 20 WPM.
		const timeline = encodeText('HI', SPEED);
		expect(timeline.totalMs).toBeCloseTo(13 * 60, 10);
		expect(timeline.events.filter((e) => e.on)).toHaveLength(6);
	});

	it('emits a single gap between characters, not 1u + 3u', () => {
		const timeline = encodeText('HI', SPEED);
		const gaps = timeline.events.filter((e) => !e.on).map((e) => e.durMs);
		expect(gaps).toEqual([60, 60, 60, 180, 60]);
	});

	it('never leaves a gap hanging at the end', () => {
		const timeline = encodeText('HI OM', SPEED);
		expect(timeline.events.at(-1)?.on).toBe(true);
		expect(timeline.totalMs).toBe(timeline.chars.at(-1)?.endMs);
	});

	it('keeps events contiguous and ordered', () => {
		const timeline = encodeText('CQ DE PY2ABC', FARNSWORTH);
		let at = 0;
		for (const event of timeline.events) {
			expect(event.startMs).toBeCloseTo(at, 10);
			expect(event.durMs).toBeGreaterThan(0);
			at += event.durMs;
		}
		expect(timeline.totalMs).toBeCloseTo(at, 10);
	});

	it('spends PARIS worth of time on PARIS', () => {
		const timeline = encodeText('PARIS', SPEED);
		const d = durationsFor(SPEED);
		expect(timeline.totalMs + d.wordGapMs).toBeCloseTo(parisWordMs(SPEED), 6);
		expect(timeline.totalMs + d.wordGapMs).toBeCloseTo(50 * unitMsFor(SPEED.charWpm), 6);
	});

	it('is empty for empty input', () => {
		const timeline = encodeText('   ', SPEED);
		expect(timeline.events).toEqual([]);
		expect(timeline.chars).toEqual([]);
		expect(timeline.totalMs).toBe(0);
	});

	it('scales inversely with character speed', () => {
		const slow = encodeText('PARIS', { charWpm: 15, effectiveWpm: 15 });
		const fast = encodeText('PARIS', { charWpm: 30, effectiveWpm: 30 });
		expect(slow.totalMs).toBeCloseTo(2 * fast.totalMs, 6);
	});

	it('stretches only the gaps under Farnsworth', () => {
		const plain = encodeText('HI OM', SPEED);
		const spaced = encodeText('HI OM', FARNSWORTH);
		const tones = (t: Timeline) => t.events.filter((e) => e.on).map((e) => e.durMs);
		expect(tones(spaced)).toEqual(tones(plain));
		expect(spaced.totalMs).toBeGreaterThan(plain.totalMs);
	});
});

describe('character index', () => {
	it('has one index per event', () => {
		const timeline = encodeText('HI OM', SPEED);
		expect(timeline.charIndexAt).toHaveLength(timeline.events.length);
	});

	it('points every event at a real character, in order', () => {
		const timeline = encodeText('HI OM', SPEED);
		let previous = 0;
		for (const index of timeline.charIndexAt) {
			expect(index).toBeGreaterThanOrEqual(0);
			expect(index).toBeLessThan(timeline.chars.length);
			expect(index).toBeGreaterThanOrEqual(previous);
			previous = index;
		}
	});

	it('attributes a gap to the character it closes', () => {
		const timeline = encodeText('HI', SPEED);
		// H is 4 dits + 3 gaps = 7 events; the inter-character gap is the 8th.
		expect(timeline.events[7].on).toBe(false);
		expect(timeline.events[7].durMs).toBe(180);
		expect(timeline.charIndexAt[7]).toBe(0);
		expect(timeline.charIndexAt[8]).toBe(1);
	});

	it('locates each character where its own span says it is', () => {
		const timeline = encodeText('OM', SPEED);
		for (const [index, char] of timeline.chars.entries()) {
			const tones = timeline.events.filter(
				(event, i) => event.on && timeline.charIndexAt[i] === index
			);
			const last = tones.at(-1)!;
			expect(tones[0].startMs).toBe(char.startMs);
			expect(last.startMs + last.durMs).toBe(char.endMs);
		}
	});
});

describe('timeline read back as a pattern', () => {
	it('reproduces the pattern of every character in the table', () => {
		for (const c of CHARACTERS) {
			const timeline = encodeChar(c.char, SPEED);
			expect(timelineToPattern(timeline, SPEED), `${c.char} did not survive encoding`).toBe(
				c.pattern
			);
		}
	});

	it('reproduces words and word breaks', () => {
		expect(timelineToPattern(encodeText('HI OM', SPEED), SPEED)).toBe('.... .. / --- --');
	});

	it('stays readable under Farnsworth spacing', () => {
		expect(timelineToPattern(encodeText('HI OM', FARNSWORTH), FARNSWORTH)).toBe('.... .. / --- --');
	});
});
