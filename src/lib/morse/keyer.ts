/**
 * Keying state machine. Receives timestamped key events and produces
 * elements — it does not know about keyboard, audio, or the DOM (ARCHITECTURE
 * camada 0).
 *
 * Two families of input share one class: straight key (`down`/`up`, ROADMAP
 * fase 2) where the operator's own hold duration decides dit or dah, and
 * iambic paddle (`paddleDown`/`paddleUp`, fase 5) where the *keyer* generates
 * elements on its own clock — the paddles only say which element(s) are
 * wanted, `tick()` is what actually produces them. Mixing the two APIs on the
 * wrong mode throws rather than silently doing nothing.
 *
 * Iambic timing is schedule-based, not `tick()`-cadence-based: starting an
 * element computes its exact end time from `durationsFor(speed)` up front,
 * and `tick()` only checks whether that already-decided boundary has been
 * crossed. This keeps element/gap durations exact regardless of how often or
 * irregularly the caller polls `tick()` (e.g. from `requestAnimationFrame`).
 */

import type { Element } from './alphabet';
import { decodeThresholds } from './decode';
import type { TimelineEvent } from './encode';
import { durationsFor, type SpeedSettings } from './timing';

export type KeyerMode = 'straight' | 'iambic-a' | 'iambic-b';
export type Paddle = 'dit' | 'dah';

export interface KeyedElement {
	element: Element;
	startMs: number;
	durMs: number;
	/** Silence that preceded this element. 0 for the very first element. */
	gapBeforeMs: number;
}

export interface KeyerSnapshot {
	toneOn: boolean;
	elements: readonly KeyedElement[];
	/** Pattern of the character still being formed, e.g. `'.-'` mid-`A`. */
	currentPattern: string;
}

export class Keyer {
	private readonly mode: KeyerMode;
	private speed: SpeedSettings;

	private toneOn = false;
	private pressStartMs = 0;
	private lastToneEndMs: number | undefined;
	private readonly elementsList: KeyedElement[] = [];
	private pattern = '';

	// Iambic-only state. `iambicState` is the source of truth for what the
	// keyer is doing; `ditPressed`/`dahPressed` are live paddle state, sampled
	// at each decision point rather than pushed through as events.
	private ditPressed = false;
	private dahPressed = false;
	private iambicState: 'idle' | 'element' | 'gap' = 'idle';
	private elementType: Element | undefined;
	private elementStartMs = 0;
	private elementEndMs = 0;
	private gapEndMs = 0;
	private lastElementType: Element | undefined;
	/**
	 * Paddle memory (RF-4.2): the opposite-to-current paddle was touched while
	 * an element was sending or its gap was running, even though it may
	 * already be released by the time that element finishes. Whether this is
	 * honored at the next decision point is exactly the iambic-A/B split —
	 * see `decideNext`.
	 */
	private latched: Paddle | undefined;

	onToneChange?: (on: boolean, timeMs: number) => void;
	onElement?: (el: KeyedElement) => void;

	constructor(opts: { mode: KeyerMode; speed: SpeedSettings }) {
		this.mode = opts.mode;
		this.speed = opts.speed;
	}

	setSpeed(speed: SpeedSettings): void {
		this.speed = speed;
	}

	/** Presses the straight key. Ignored if already down (guards a stray repeat). */
	down(timeMs: number): void {
		this.assertStraight('down');
		if (this.toneOn) return;
		this.toneOn = true;
		this.pressStartMs = timeMs;
		this.onToneChange?.(true, timeMs);
	}

	/** Releases the straight key: classifies the press as a dit or a dah. */
	up(timeMs: number): void {
		this.assertStraight('up');
		if (!this.toneOn) return;
		this.toneOn = false;

		const durMs = timeMs - this.pressStartMs;
		const gapBeforeMs =
			this.elementsList.length === 0 ? 0 : this.pressStartMs - (this.lastToneEndMs ?? this.pressStartMs);
		const element: Element = durMs < decodeThresholds(this.speed).ditDahMs ? 'dit' : 'dah';
		const keyed: KeyedElement = { element, startMs: this.pressStartMs, durMs, gapBeforeMs };

		this.elementsList.push(keyed);
		this.pattern += element === 'dit' ? '.' : '-';
		this.lastToneEndMs = timeMs;

		this.onToneChange?.(false, timeMs);
		this.onElement?.(keyed);
	}

	/** Presses a paddle. Ignored if that paddle is already held (guards a stray repeat). */
	paddleDown(paddle: Paddle, timeMs: number): void {
		this.assertIambic('paddleDown');
		const already = paddle === 'dit' ? this.ditPressed : this.dahPressed;
		if (paddle === 'dit') this.ditPressed = true;
		else this.dahPressed = true;
		if (already) return;

		if (this.iambicState === 'idle') {
			this.startNextOrIdle(timeMs);
			return;
		}
		// Mid-cycle: remember a touch on the paddle opposite to what's
		// currently sending (or was just sent, during the inter-element gap).
		const activeType = this.iambicState === 'element' ? this.elementType : this.lastElementType;
		if (activeType !== undefined && paddle !== activeType) this.latched = paddle;
	}

	/** Releases a paddle. The element already in flight, if any, always finishes at its full length. */
	paddleUp(paddle: Paddle, _timeMs: number): void {
		this.assertIambic('paddleUp');
		if (paddle === 'dit') this.ditPressed = false;
		else this.dahPressed = false;
	}

	/**
	 * Advances internal time.
	 *
	 * Straight key: only clears `currentPattern` once the trailing silence
	 * crosses the char-gap threshold — the character it belonged to has
	 * already been reported via `onElement`; this just tells the UI a fresh
	 * character is starting.
	 *
	 * Iambic: fires whatever element/gap boundaries `timeMs` has now reached
	 * (looped, in case more than one boundary was crossed since the last
	 * call), then applies the same char-gap clearing once idle.
	 */
	tick(timeMs: number): void {
		if (this.mode === 'straight') {
			if (this.toneOn || this.pattern === '' || this.lastToneEndMs === undefined) return;
			const gapMs = timeMs - this.lastToneEndMs;
			if (gapMs >= decodeThresholds(this.speed).elementCharMs) {
				this.pattern = '';
			}
			return;
		}

		for (;;) {
			if (this.iambicState === 'element' && timeMs >= this.elementEndMs) {
				this.finishElement(this.elementEndMs);
			} else if (this.iambicState === 'gap' && timeMs >= this.gapEndMs) {
				this.startNextOrIdle(this.gapEndMs);
			} else {
				break;
			}
		}

		if (this.iambicState === 'idle' && this.pattern !== '' && this.lastToneEndMs !== undefined) {
			const gapMs = timeMs - this.lastToneEndMs;
			if (gapMs >= decodeThresholds(this.speed).elementCharMs) this.pattern = '';
		}
	}

	snapshot(): KeyerSnapshot {
		return { toneOn: this.toneOn, elements: [...this.elementsList], currentPattern: this.pattern };
	}

	reset(): void {
		this.toneOn = false;
		this.pressStartMs = 0;
		this.lastToneEndMs = undefined;
		this.elementsList.length = 0;
		this.pattern = '';

		this.ditPressed = false;
		this.dahPressed = false;
		this.iambicState = 'idle';
		this.elementType = undefined;
		this.elementStartMs = 0;
		this.elementEndMs = 0;
		this.gapEndMs = 0;
		this.lastElementType = undefined;
		this.latched = undefined;
	}

	/** What element the paddles (plus, in mode B, paddle memory) call for next, if any. */
	private decideNext(): Element | undefined {
		if (this.ditPressed && this.dahPressed) {
			return this.lastElementType === 'dit' ? 'dah' : 'dit';
		}
		if (this.ditPressed) return 'dit';
		if (this.dahPressed) return 'dah';

		// Neither paddle is held right now. Mode B still honors a touch that
		// happened during the last element/gap; mode A treats a fully-released
		// paddle set as "stop", full stop — that's the entire A/B difference.
		if (this.mode === 'iambic-b' && this.latched) {
			const el = this.latched;
			this.latched = undefined;
			return el;
		}
		return undefined;
	}

	private startElement(type: Element, atMs: number): void {
		const d = durationsFor(this.speed);
		this.elementType = type;
		this.elementStartMs = atMs;
		this.elementEndMs = atMs + (type === 'dit' ? d.ditMs : d.dahMs);
		this.iambicState = 'element';
		this.toneOn = true;
		this.latched = undefined; // this cycle already used it, or it was stale
		this.onToneChange?.(true, atMs);
	}

	private finishElement(atMs: number): void {
		const type = this.elementType!;
		const durMs = atMs - this.elementStartMs;
		const gapBeforeMs =
			this.elementsList.length === 0
				? 0
				: this.elementStartMs - (this.lastToneEndMs ?? this.elementStartMs);
		const keyed: KeyedElement = { element: type, startMs: this.elementStartMs, durMs, gapBeforeMs };

		this.elementsList.push(keyed);
		this.pattern += type === 'dit' ? '.' : '-';
		this.lastToneEndMs = atMs;
		this.lastElementType = type;
		this.toneOn = false;
		this.onToneChange?.(false, atMs);
		this.onElement?.(keyed);

		this.iambicState = 'gap';
		this.gapEndMs = atMs + durationsFor(this.speed).elementGapMs;
	}

	private startNextOrIdle(atMs: number): void {
		const next = this.decideNext();
		if (next) {
			this.startElement(next, atMs);
		} else {
			this.iambicState = 'idle';
			this.toneOn = false;
			this.latched = undefined; // unconsumed (mode A, or nothing pressed): don't leak into the next squeeze
		}
	}

	private assertStraight(method: 'down' | 'up'): void {
		if (this.mode !== 'straight') {
			throw new Error(`Keyer.${method}() is for straight key mode; this keyer is in '${this.mode}'`);
		}
	}

	private assertIambic(method: 'paddleDown' | 'paddleUp'): void {
		if (this.mode === 'straight') {
			throw new Error(`Keyer.${method}() is for iambic mode; this keyer is in 'straight'`);
		}
	}
}

/**
 * Turns `Keyer.snapshot().elements` into the on/off shape `decode.decodeTimeline`
 * consumes, so a live `/send` session can feed its own elements straight into
 * the same decoder that `encodeText`'s output round-trips through.
 *
 * `trailingSilenceMs` — silence observed since the last element ended but not
 * yet closed by another `up()` — lets the caller show a word gap appearing as
 * the user simply stops keying, without waiting for a next element that may
 * never come.
 */
export function elementsToTimelineEvents(
	elements: readonly KeyedElement[],
	trailingSilenceMs = 0
): TimelineEvent[] {
	const events: TimelineEvent[] = [];
	for (const el of elements) {
		if (el.gapBeforeMs > 0) {
			events.push({ on: false, startMs: el.startMs - el.gapBeforeMs, durMs: el.gapBeforeMs });
		}
		events.push({ on: true, startMs: el.startMs, durMs: el.durMs });
	}
	if (trailingSilenceMs > 0 && elements.length > 0) {
		const last = elements[elements.length - 1];
		events.push({ on: false, startMs: last.startMs + last.durMs, durMs: trailingSilenceMs });
	}
	return events;
}
