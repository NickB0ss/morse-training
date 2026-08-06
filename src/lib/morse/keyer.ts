/**
 * Keying state machine. Receives timestamped key events and produces
 * elements — it does not know about keyboard, audio, or the DOM (ARCHITECTURE
 * camada 0).
 *
 * ROADMAP fase 2 covers straight key only: `down`/`up`, the duration between
 * them decides dit or dah. Iambic paddle input (`paddleDown`/`paddleUp`) is
 * deliberately left unimplemented — the methods exist so the contract in
 * MODULES.md type-checks and callers can be written against it now, but they
 * throw. Squeeze keying and paddle memory are subtle enough to deserve their
 * own focused pass with their own tests (fase 5), not a half-built version
 * bolted onto this one.
 */

import type { Element } from './alphabet';
import { decodeThresholds } from './decode';
import type { TimelineEvent } from './encode';
import type { SpeedSettings } from './timing';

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

	paddleDown(_paddle: Paddle, _timeMs: number): void {
		throw new Error('iambic keying is not implemented yet (see docs/ROADMAP.md fase 5)');
	}

	paddleUp(_paddle: Paddle, _timeMs: number): void {
		throw new Error('iambic keying is not implemented yet (see docs/ROADMAP.md fase 5)');
	}

	/**
	 * Advances internal time. For the straight key this only clears
	 * `currentPattern` once the trailing silence crosses the char-gap
	 * threshold — the character it belonged to has already been reported via
	 * `onElement`; this just tells the UI a fresh character is starting.
	 */
	tick(timeMs: number): void {
		if (this.toneOn || this.pattern === '' || this.lastToneEndMs === undefined) return;
		const gapMs = timeMs - this.lastToneEndMs;
		if (gapMs >= decodeThresholds(this.speed).elementCharMs) {
			this.pattern = '';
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
	}

	private assertStraight(method: 'down' | 'up'): void {
		if (this.mode !== 'straight') {
			throw new Error(`Keyer.${method}() is for straight key mode; this keyer is in '${this.mode}'`);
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
