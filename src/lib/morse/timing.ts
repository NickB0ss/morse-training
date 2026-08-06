/**
 * Speed math: words per minute in, milliseconds out.
 *
 * Every other module asks this one how long something lasts. Nobody else in
 * the codebase computes `1200 / wpm` — if that expression shows up elsewhere,
 * it is in the wrong place.
 *
 * Formulas and their justification: docs/MORSE-REFERENCE.md §2 and §3.
 */

/**
 * `PARIS ` — the standard word — is exactly 50 units long, which is what makes
 * "words per minute" a well defined unit of speed.
 */
export const PARIS_UNITS = 50;
/** Of those 50 units, 31 are tone or intra-character gap (the characters). */
export const PARIS_ELEMENT_UNITS = 31;
/** The remaining 19 are inter-character and inter-word gaps (the spacing). */
export const PARIS_GAP_UNITS = 19;

/**
 * Character speed floor. Not a technical limit: slow characters teach the
 * wrong sound and the habit is hard to unlearn, so slowness is obtained with
 * Farnsworth spacing instead. See SPEC §1.1 / ARCHITECTURE D-7.
 */
export const MIN_CHAR_WPM = 15;
export const MAX_CHAR_WPM = 60;
/** Effective speed can go well below the character speed — that is the point. */
export const MIN_EFFECTIVE_WPM = 3;

export interface SpeedSettings {
	/** Speed of the character itself. Never below {@link MIN_CHAR_WPM}. */
	charWpm: number;
	/** Farnsworth: average speed including the stretched gaps. `<= charWpm`. */
	effectiveWpm: number;
}

export const DEFAULT_SPEED: SpeedSettings = { charWpm: 20, effectiveWpm: 12 };

export interface Durations {
	/** The dit. Every other duration is a multiple of it. */
	readonly unitMs: number;
	readonly ditMs: number;
	readonly dahMs: number;
	/** Silence between elements of the same character. Never stretched. */
	readonly elementGapMs: number;
	/** Silence between characters: 3 units, or stretched by Farnsworth. */
	readonly charGapMs: number;
	/** Silence between words: 7 units, or stretched by Farnsworth. */
	readonly wordGapMs: number;
}

function assertSpeed(wpm: number, name: string): void {
	if (!Number.isFinite(wpm) || wpm <= 0) {
		throw new RangeError(`${name} must be a positive finite number, got ${wpm}`);
	}
}

/** `unit_ms = 60000 / (50 · wpm) = 1200 / wpm`. */
export function unitMsFor(charWpm: number): number {
	assertSpeed(charWpm, 'charWpm');
	return 60000 / (PARIS_UNITS * charWpm);
}

/** Inverse of {@link unitMsFor}: how fast is a keyer whose dit lasts `unitMs`? */
export function wpmFromUnitMs(unitMs: number): number {
	assertSpeed(unitMs, 'unitMs');
	return 60000 / (PARIS_UNITS * unitMs);
}

/**
 * Puts a speed setting inside the range the product allows: character speed
 * within [MIN_CHAR_WPM, MAX_CHAR_WPM], effective speed never above it.
 */
export function clampSpeed(speed: SpeedSettings): SpeedSettings {
	const charWpm = Math.min(Math.max(speed.charWpm, MIN_CHAR_WPM), MAX_CHAR_WPM);
	const effectiveWpm = Math.min(Math.max(speed.effectiveWpm, MIN_EFFECTIVE_WPM), charWpm);
	return { charWpm, effectiveWpm };
}

/**
 * Length of one unit of *gap*, which is what Farnsworth stretches.
 *
 * The character is sent at `c` WPM, so its 31 units cost `37200/c` ms. A word
 * at `s` effective WPM must last `60000/s` ms in total, so whatever is left
 * over is spread across the 19 gap units of `PARIS `:
 *
 * ```
 * gapUnit = (60000/s − 37200/c) / 19
 * ```
 *
 * With `s === c` this collapses back to `1200/c` — the plain 1 unit gap — which
 * is the invariant that says the implementation is right.
 */
function gapUnitMsFor(charWpm: number, effectiveWpm: number): number {
	const unitMs = unitMsFor(charWpm);
	if (effectiveWpm >= charWpm) return unitMs;
	const paddingMs = 60000 / effectiveWpm - (PARIS_ELEMENT_UNITS * 60000) / (PARIS_UNITS * charWpm);
	// Guard: a gap unit shorter than a dit would mean the characters run
	// together, which no effective speed should ever produce.
	return Math.max(paddingMs / PARIS_GAP_UNITS, unitMs);
}

/** Every duration implied by a speed setting. */
export function durationsFor(speed: SpeedSettings): Durations {
	assertSpeed(speed.charWpm, 'charWpm');
	assertSpeed(speed.effectiveWpm, 'effectiveWpm');

	const unitMs = unitMsFor(speed.charWpm);
	const gapUnitMs = gapUnitMsFor(speed.charWpm, speed.effectiveWpm);

	return {
		unitMs,
		ditMs: unitMs,
		dahMs: 3 * unitMs,
		elementGapMs: unitMs,
		charGapMs: 3 * gapUnitMs,
		wordGapMs: 7 * gapUnitMs
	};
}

/**
 * How long `PARIS ` takes at this speed, in ms. At `effectiveWpm` words per
 * minute this must be `60000 / effectiveWpm` — a direct check that the
 * Farnsworth stretch actually lands on the requested average speed.
 */
export function parisWordMs(speed: SpeedSettings): number {
	const d = durationsFor(speed);
	return PARIS_ELEMENT_UNITS * d.unitMs + 4 * d.charGapMs + d.wordGapMs;
}
