import { describe, expect, it } from 'vitest';
import { decodeTimeline } from './decode';
import { elementsToTimelineEvents, Keyer } from './keyer';
import type { SpeedSettings } from './timing';

// No Farnsworth, round numbers: unit 60 ms, dit/dah threshold 120 ms.
const SPEED: SpeedSettings = { charWpm: 20, effectiveWpm: 20 };

describe('Keyer — straight key', () => {
	it('classifies a short press as a dit and a long one as a dah', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		keyer.down(0);
		keyer.up(60); // well under the 120 ms threshold
		keyer.down(300);
		keyer.up(480); // well over it

		const elements = keyer.snapshot().elements;
		expect(elements).toHaveLength(2);
		expect(elements[0]).toMatchObject({ element: 'dit', startMs: 0, durMs: 60 });
		expect(elements[1]).toMatchObject({ element: 'dah', startMs: 300, durMs: 180 });
	});

	it('records the silence before each element, 0 for the first', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		keyer.down(0);
		keyer.up(60);
		keyer.down(240); // 180 ms gap since the first element ended
		keyer.up(300);

		const elements = keyer.snapshot().elements;
		expect(elements[0].gapBeforeMs).toBe(0);
		expect(elements[1].gapBeforeMs).toBe(180);
	});

	it('reports the tone gate immediately, on both edges', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		const changes: Array<[boolean, number]> = [];
		keyer.onToneChange = (on, t) => changes.push([on, t]);

		keyer.down(10);
		keyer.up(70);

		expect(changes).toEqual([
			[true, 10],
			[false, 70]
		]);
	});

	it('calls onElement once per completed press, not on down', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		const seen: string[] = [];
		keyer.onElement = (el) => seen.push(el.element);

		keyer.down(0);
		expect(seen).toEqual([]);
		keyer.up(60);
		expect(seen).toEqual(['dit']);
	});

	it('builds currentPattern as elements complete, within one character', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		keyer.down(0);
		keyer.up(60); // dit
		keyer.down(120); // 60 ms gap: still inside the same character
		keyer.up(300); // dah
		expect(keyer.snapshot().currentPattern).toBe('.-');
	});

	it('clears currentPattern once tick observes a char-gap of silence', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		keyer.down(0);
		keyer.up(60);
		expect(keyer.snapshot().currentPattern).toBe('.');

		keyer.tick(60 + 100); // 100 ms < 120 ms threshold: character still open
		expect(keyer.snapshot().currentPattern).toBe('.');

		keyer.tick(60 + 130); // past the threshold: character is done forming
		expect(keyer.snapshot().currentPattern).toBe('');
	});

	it('ignores a duplicate down while the key is already held', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		const changes: boolean[] = [];
		keyer.onToneChange = (on) => changes.push(on);

		keyer.down(0);
		keyer.down(30); // e.g. a second keydown before keyup, should be a no-op
		keyer.up(60);

		expect(changes).toEqual([true, false]);
		expect(keyer.snapshot().elements).toHaveLength(1);
	});

	it('ignores an up with no matching down', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		keyer.up(100);
		expect(keyer.snapshot().elements).toHaveLength(0);
		expect(keyer.snapshot().toneOn).toBe(false);
	});

	it('reset() clears elements, pattern, and tone state', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		keyer.down(0);
		keyer.up(60);
		keyer.down(200);

		keyer.reset();

		const snap = keyer.snapshot();
		expect(snap.elements).toHaveLength(0);
		expect(snap.currentPattern).toBe('');
		expect(snap.toneOn).toBe(false);
	});

	it('reflects tone state and reacts to a later speed change for new elements', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		keyer.down(0);
		expect(keyer.snapshot().toneOn).toBe(true);
		keyer.up(60);
		expect(keyer.snapshot().toneOn).toBe(false);

		// Slow way down: what used to be a dah-length press is now a dit.
		keyer.setSpeed({ charWpm: 15, effectiveWpm: 15 }); // unit 80 ms, threshold 160 ms
		keyer.down(1000);
		keyer.up(1150); // 150 ms < 160 ms threshold
		expect(keyer.snapshot().elements.at(-1)?.element).toBe('dit');
	});
});

describe('Keyer — straight-only guard', () => {
	it('rejects down/up when constructed for an iambic mode', () => {
		const keyer = new Keyer({ mode: 'iambic-a', speed: SPEED });
		expect(() => keyer.down(0)).toThrow();
		expect(() => keyer.up(0)).toThrow();
	});
});

describe('Keyer — iambic paddle (not implemented until fase 5)', () => {
	it('throws from paddleDown and paddleUp', () => {
		const keyer = new Keyer({ mode: 'iambic-a', speed: SPEED });
		expect(() => keyer.paddleDown('dit', 0)).toThrow();
		expect(() => keyer.paddleUp('dit', 0)).toThrow();
	});
});

describe('elementsToTimelineEvents + decodeTimeline', () => {
	it('lets a keyed "HI" decode back to "HI" — the fase 2 acceptance case', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		// H = ...., I = ..  (dits at 60 ms, 60 ms element gaps, 180 ms char gap)
		let t = 0;
		const press = (durMs: number, gapAfter: number) => {
			keyer.down(t);
			t += durMs;
			keyer.up(t);
			t += gapAfter;
		};
		press(60, 60); // .
		press(60, 60); // .
		press(60, 60); // .
		press(60, 180); // . (then char gap)
		press(60, 60); // .
		press(60, 0); // .

		const events = elementsToTimelineEvents(keyer.snapshot().elements);
		const decoded = decodeTimeline(events, { speed: SPEED });
		expect(decoded.map((d) => d.char).join('')).toBe('HI');
	});

	it('includes trailing silence so a pause reads as a pending word gap', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		keyer.down(0);
		keyer.up(60); // E
		const events = elementsToTimelineEvents(keyer.snapshot().elements, 350); // long pause
		const decoded = decodeTimeline(events, { speed: SPEED });
		expect(decoded.map((d) => d.char)).toEqual(['E', ' ']);
	});

	it('is empty for no elements, ignoring a zero trailing silence', () => {
		expect(elementsToTimelineEvents([], 0)).toEqual([]);
	});
});
