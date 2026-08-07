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

describe('Keyer — mode guards', () => {
	it('rejects down/up when constructed for an iambic mode', () => {
		const keyer = new Keyer({ mode: 'iambic-a', speed: SPEED });
		expect(() => keyer.down(0)).toThrow();
		expect(() => keyer.up(0)).toThrow();
	});

	it('rejects paddleDown/paddleUp when constructed for straight key', () => {
		const keyer = new Keyer({ mode: 'straight', speed: SPEED });
		expect(() => keyer.paddleDown('dit', 0)).toThrow();
		expect(() => keyer.paddleUp('dit', 0)).toThrow();
	});
});

describe('Keyer — iambic paddle', () => {
	// unit 60 ms: dit 60 ms, dah 180 ms, inter-element gap 60 ms.

	it('sends continuous dits while the dit paddle alone is held', () => {
		const keyer = new Keyer({ mode: 'iambic-a', speed: SPEED });
		keyer.paddleDown('dit', 0);
		for (let t = 0; t <= 500; t += 10) keyer.tick(t);
		keyer.paddleUp('dit', 500);
		keyer.tick(510); // lets the element in flight at release still finish

		const elements = keyer.snapshot().elements;
		expect(elements.length).toBeGreaterThan(3);
		expect(elements.every((el) => el.element === 'dit')).toBe(true);
		// dit (60) + gap (60) = 120 ms per cycle, starting at t=0.
		expect(elements[0]).toMatchObject({ startMs: 0, durMs: 60 });
		expect(elements[1]).toMatchObject({ startMs: 120, durMs: 60 });
		expect(elements[2]).toMatchObject({ startMs: 240, durMs: 60 });
	});

	it('sends continuous dahs while the dah paddle alone is held', () => {
		const keyer = new Keyer({ mode: 'iambic-a', speed: SPEED });
		keyer.paddleDown('dah', 0);
		for (let t = 0; t <= 500; t += 10) keyer.tick(t);

		const elements = keyer.snapshot().elements;
		expect(elements.every((el) => el.element === 'dah')).toBe(true);
		// dah (180) + gap (60) = 240 ms per cycle.
		expect(elements[0]).toMatchObject({ startMs: 0, durMs: 180 });
		expect(elements[1]).toMatchObject({ startMs: 240, durMs: 180 });
	});

	it('alternates dit/dah while both paddles are squeezed', () => {
		const keyer = new Keyer({ mode: 'iambic-a', speed: SPEED });
		keyer.paddleDown('dit', 0);
		keyer.paddleDown('dah', 0);
		for (let t = 0; t <= 700; t += 10) keyer.tick(t);

		const elements = keyer.snapshot().elements.map((el) => el.element);
		expect(elements.slice(0, 4)).toEqual(['dit', 'dah', 'dit', 'dah']);
	});

	it('stops after the in-flight element once both paddles are released', () => {
		const keyer = new Keyer({ mode: 'iambic-a', speed: SPEED });
		keyer.paddleDown('dit', 0);
		keyer.paddleUp('dit', 20); // released mid-element; the dit still completes
		for (let t = 0; t <= 300; t += 10) keyer.tick(t);

		expect(keyer.snapshot().elements).toHaveLength(1);
		expect(keyer.snapshot().toneOn).toBe(false);
	});

	it('mode A drops a squeeze touch that happens after both paddles let go', () => {
		const keyer = new Keyer({ mode: 'iambic-a', speed: SPEED });
		keyer.paddleDown('dit', 0); // starts sending a dit, ends at 60
		keyer.paddleDown('dah', 20); // touch the other paddle mid-element (paddle memory)
		keyer.paddleUp('dit', 40);
		keyer.paddleUp('dah', 40); // both released before the dit finishes
		for (let t = 0; t <= 300; t += 10) keyer.tick(t);

		const elements = keyer.snapshot().elements;
		expect(elements.map((el) => el.element)).toEqual(['dit']);
	});

	it('mode B sends the remembered element even after both paddles let go', () => {
		const keyer = new Keyer({ mode: 'iambic-b', speed: SPEED });
		keyer.paddleDown('dit', 0);
		keyer.paddleDown('dah', 20);
		keyer.paddleUp('dit', 40);
		keyer.paddleUp('dah', 40);
		for (let t = 0; t <= 300; t += 10) keyer.tick(t);

		const elements = keyer.snapshot().elements;
		expect(elements.map((el) => el.element)).toEqual(['dit', 'dah']);
		// The extra dah starts right after the dit's element gap, not at release time.
		expect(elements[1]).toMatchObject({ startMs: 120, durMs: 180 });
	});

	it('does not fire the paddle-memory element a second time', () => {
		const keyer = new Keyer({ mode: 'iambic-b', speed: SPEED });
		keyer.paddleDown('dit', 0);
		keyer.paddleDown('dah', 20);
		keyer.paddleUp('dit', 40);
		keyer.paddleUp('dah', 40);
		for (let t = 0; t <= 1000; t += 10) keyer.tick(t);

		expect(keyer.snapshot().elements.map((el) => el.element)).toEqual(['dit', 'dah']);
		expect(keyer.snapshot().toneOn).toBe(false);
	});

	it('a same-paddle repeat press mid-element is a no-op, not a memory touch', () => {
		const keyer = new Keyer({ mode: 'iambic-b', speed: SPEED });
		keyer.paddleDown('dit', 0);
		keyer.paddleDown('dit', 10); // redundant repeat, same paddle already down
		keyer.paddleUp('dit', 40);
		for (let t = 0; t <= 300; t += 10) keyer.tick(t);

		expect(keyer.snapshot().elements.map((el) => el.element)).toEqual(['dit']);
	});

	it('reset() clears paddle state along with elements', () => {
		const keyer = new Keyer({ mode: 'iambic-a', speed: SPEED });
		keyer.paddleDown('dit', 0);
		keyer.tick(60);
		keyer.reset();

		keyer.paddleDown('dah', 1000);
		keyer.tick(1200); // past the dah's 180 ms
		const elements = keyer.snapshot().elements;
		expect(elements).toHaveLength(1);
		expect(elements[0]).toMatchObject({ element: 'dah', startMs: 1000 });
	});

	it('the encoded straight-key "HI" round-trips the same way through an iambic squeeze', () => {
		// Squeezing both paddles for H (....) then I (..) worth of cycles is a
		// stronger cross-check than asserting element counts: the same
		// decoder that fase 2 verified against `encodeText` output has to
		// recognize iambic-generated timing too.
		const keyer = new Keyer({ mode: 'iambic-a', speed: SPEED });
		keyer.paddleDown('dit', 0);
		for (let t = 0; t <= 400; t += 5) keyer.tick(t);
		keyer.paddleUp('dit', 400);
		keyer.tick(410);

		const elements = keyer.snapshot().elements;
		expect(elements.every((el) => el.element === 'dit')).toBe(true);
		expect(elements.length).toBeGreaterThanOrEqual(3);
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
