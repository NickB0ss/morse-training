import { describe, it, expect } from 'vitest';
import { CHARACTERS } from './alphabet';
import { decodeThresholds, decodeTimeline, estimateThresholds, patternToText, UNKNOWN_CHAR } from './decode';
import { encodeText, textToPattern, type TimelineEvent } from './encode';
import { DEFAULT_SPEED, type SpeedSettings } from './timing';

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

// No Farnsworth, round numbers: unit 60 ms. dit/dah threshold 120 ms,
// element/char-gap threshold 120 ms, char/word-gap threshold 300 ms.
const SPEED: SpeedSettings = { charWpm: 20, effectiveWpm: 20 };

describe('decodeThresholds', () => {
	it('collapses to the textbook 2u / 2u / 5u table with no Farnsworth', () => {
		const t = decodeThresholds(SPEED);
		expect(t.ditDahMs).toBe(120);
		expect(t.elementCharMs).toBe(120);
		expect(t.charWordMs).toBe(300);
	});

	it('stretches the gap thresholds, but not the dit/dah one, under Farnsworth', () => {
		const t = decodeThresholds({ charWpm: 20, effectiveWpm: 10 });
		expect(t.ditDahMs).toBe(120); // element timing is never stretched
		expect(t.elementCharMs).toBeGreaterThan(120);
		expect(t.charWordMs).toBeGreaterThan(t.elementCharMs);
	});
});

describe('decodeTimeline', () => {
	it('decodes a dit followed by a char gap, then a dah — MORSE-REFERENCE example', () => {
		const events: TimelineEvent[] = [
			{ on: true, startMs: 0, durMs: 60 }, // E
			{ on: false, startMs: 60, durMs: 180 }, // char gap
			{ on: true, startMs: 240, durMs: 180 } // T
		];
		const decoded = decodeTimeline(events, { speed: SPEED });
		expect(decoded.map((d) => d.char)).toEqual(['E', 'T']);
	});

	it('round-trips through encodeText for plain text', () => {
		for (const text of ['HELLO WORLD', 'CQ CQ CQ DE PY2ABC K', 'PARIS']) {
			const timeline = encodeText(text, SPEED);
			const decoded = decodeTimeline(timeline.events, { speed: SPEED });
			expect(decoded.map((d) => d.char).join('')).toBe(timeline.text);
		}
	});

	it('round-trips under Farnsworth spacing too', () => {
		const speed: SpeedSettings = { charWpm: 20, effectiveWpm: 10 };
		const timeline = encodeText('HI OM', speed);
		const decoded = decodeTimeline(timeline.events, { speed });
		expect(decoded.map((d) => d.char).join('')).toBe('HI OM');
	});

	it('defaults to DEFAULT_SPEED when no speed is given', () => {
		const timeline = encodeText('HI', DEFAULT_SPEED);
		const decoded = decodeTimeline(timeline.events);
		expect(decoded.map((d) => d.char).join('')).toBe('HI');
	});

	it('ignores leading silence before the first element', () => {
		const events: TimelineEvent[] = [
			{ on: false, startMs: 0, durMs: 1000 },
			{ on: true, startMs: 1000, durMs: 60 }
		];
		expect(decodeTimeline(events, { speed: SPEED }).map((d) => d.char)).toEqual(['E']);
	});

	it('accumulates a gap reported in several short slices before crossing a threshold', () => {
		// A live keyer might not hand decodeTimeline one long gap event; the
		// silence has to add up correctly across pieces regardless.
		const events: TimelineEvent[] = [
			{ on: true, startMs: 0, durMs: 60 }, // E
			{ on: false, startMs: 60, durMs: 80 }, // 80ms so far: not a char gap yet
			{ on: false, startMs: 140, durMs: 70 }, // 150ms total: now it is (>=120)
			{ on: false, startMs: 210, durMs: 100 }, // 250ms total: still not a word gap
			{ on: false, startMs: 310, durMs: 100 }, // 350ms total: now it is (>=300)
			{ on: true, startMs: 410, durMs: 60 } // E, in a new word
		];
		const decoded = decodeTimeline(events, { speed: SPEED });
		expect(decoded.map((d) => d.char)).toEqual(['E', ' ', 'E']);
		// Only one space for the one gap, no matter how many slices it arrived in.
		expect(decoded.filter((d) => d.char === ' ')).toHaveLength(1);
	});

	it('marks an element close to the dit/dah threshold as not confident', () => {
		const onThreshold: TimelineEvent[] = [{ on: true, startMs: 0, durMs: 120 }]; // exactly at 120ms
		expect(decodeTimeline(onThreshold, { speed: SPEED })[0].confident).toBe(false);

		const farFromThreshold: TimelineEvent[] = [{ on: true, startMs: 0, durMs: 60 }]; // a clean dit
		expect(decodeTimeline(farFromThreshold, { speed: SPEED })[0].confident).toBe(true);
	});

	it('marks an unrecognized pattern with UNKNOWN_CHAR but keeps the raw pattern', () => {
		const events: TimelineEvent[] = [
			{ on: true, startMs: 0, durMs: 60 },
			{ on: false, startMs: 60, durMs: 60 },
			{ on: true, startMs: 120, durMs: 60 },
			{ on: false, startMs: 180, durMs: 60 },
			{ on: true, startMs: 240, durMs: 60 },
			{ on: false, startMs: 300, durMs: 60 },
			{ on: true, startMs: 360, durMs: 60 },
			{ on: false, startMs: 420, durMs: 60 },
			{ on: true, startMs: 480, durMs: 60 },
			{ on: false, startMs: 540, durMs: 60 },
			{ on: true, startMs: 600, durMs: 60 },
			{ on: false, startMs: 660, durMs: 60 },
			{ on: true, startMs: 720, durMs: 60 } // 7 dits in a row: not in the table
		];
		const decoded = decodeTimeline(events, { speed: SPEED });
		expect(decoded).toHaveLength(1);
		expect(decoded[0]).toMatchObject({ char: UNKNOWN_CHAR, pattern: '.......' });
	});

	it('decodes adaptively from a fist that never matches DEFAULT_SPEED', () => {
		// A fist keying a whole word (with word gaps) at a made-up, nonstandard
		// speed: adaptive mode has to recover it purely from the timing, with
		// no `speed` passed in at all.
		const oddSpeed: SpeedSettings = { charWpm: 27, effectiveWpm: 27 };
		const timeline = encodeText('HI OM', oddSpeed);
		const decoded = decodeTimeline(timeline.events, { adaptive: true });
		expect(decoded.map((d) => d.char).join('')).toBe('HI OM');
	});

	it('adaptive mode ignores a `speed` passed alongside it', () => {
		const oddSpeed: SpeedSettings = { charWpm: 35, effectiveWpm: 35 };
		const timeline = encodeText('SOS', oddSpeed);
		const decoded = decodeTimeline(timeline.events, { adaptive: true, speed: DEFAULT_SPEED });
		expect(decoded.map((d) => d.char).join('')).toBe('SOS');
	});

	it('falls back to DEFAULT_SPEED thresholds with fewer than two elements to cluster', () => {
		const events: TimelineEvent[] = [{ on: true, startMs: 0, durMs: 60 }];
		const decoded = decodeTimeline(events, { adaptive: true });
		expect(decoded[0].char).toBe('E');
	});
});

describe('estimateThresholds', () => {
	it('separates dits from dahs by their own clustered midpoint, not a fixed speed', () => {
		const events: TimelineEvent[] = [
			{ on: true, startMs: 0, durMs: 50 },
			{ on: false, startMs: 50, durMs: 50 },
			{ on: true, startMs: 100, durMs: 55 },
			{ on: false, startMs: 155, durMs: 50 },
			{ on: true, startMs: 205, durMs: 150 },
			{ on: false, startMs: 355, durMs: 50 },
			{ on: true, startMs: 405, durMs: 160 }
		];
		const t = estimateThresholds(events);
		// centroids land near 52.5 (dits) and 155 (dahs); midpoint ~103.75.
		expect(t.ditDahMs).toBeGreaterThan(52.5);
		expect(t.ditDahMs).toBeLessThan(160);
	});

	it('falls back to unit-derived 3u/7u gap ratios without enough distinct gap data', () => {
		// Every gap is exactly the same 60ms element gap: no char/word gap has
		// happened yet, so clustering that into 3 buckets would be fiction.
		const events: TimelineEvent[] = [
			{ on: true, startMs: 0, durMs: 60 },
			{ on: false, startMs: 60, durMs: 60 },
			{ on: true, startMs: 120, durMs: 60 }
		];
		const t = estimateThresholds(events);
		const bySpeed = decodeThresholds(SPEED); // unit 60ms, same as the elements above
		expect(t.elementCharMs).toBeCloseTo(bySpeed.elementCharMs, 0);
		expect(t.charWordMs).toBeCloseTo(bySpeed.charWordMs, 0);
	});

	it('discards zero-duration events instead of letting them skew the estimate', () => {
		const events: TimelineEvent[] = [
			{ on: true, startMs: 0, durMs: 0 }, // keyboard bounce
			{ on: true, startMs: 0, durMs: 60 },
			{ on: false, startMs: 60, durMs: 0 },
			{ on: false, startMs: 60, durMs: 60 },
			{ on: true, startMs: 120, durMs: 180 }
		];
		const t = estimateThresholds(events);
		expect(Number.isFinite(t.ditDahMs)).toBe(true);
		expect(t.ditDahMs).toBeGreaterThan(0);
	});

	it('falls back to DEFAULT_SPEED thresholds with fewer than two elements', () => {
		expect(estimateThresholds([])).toEqual(decodeThresholds(DEFAULT_SPEED));
		expect(estimateThresholds([{ on: true, startMs: 0, durMs: 60 }])).toEqual(
			decodeThresholds(DEFAULT_SPEED)
		);
	});
});
