/**
 * Pattern -> text, and timeline -> text.
 *
 * Two distinct inputs that must not be confused. `patternToText` is
 * deterministic: dots and dashes already separated into characters.
 * `decodeTimeline` is the tolerant half — it takes *measured* durations from
 * a human fist (or anything shaped like one, including `encodeText`'s own
 * output) and has to decide, from timing alone, where one character ends and
 * the next begins.
 */

import { charOf } from './alphabet';
import type { TimelineEvent } from './encode';
import { DEFAULT_SPEED, durationsFor, type SpeedSettings } from './timing';

/** Stands in for a group of elements that is not in the table. */
export const UNKNOWN_CHAR = '?';

/** Characters people type or paste that clearly mean dot or dash. */
export function normalizePattern(pattern: string): string {
	return pattern
		.replace(/[·•∙]/g, '.')
		.replace(/[–—_]/g, '-')
		.trim();
}

/**
 * `'.... ..'` -> `'HI'`, `'.... .. / -- --'` -> `'HI OM'`.
 *
 * Words separate on `/` or on a run of two or more spaces; characters separate
 * on a single space. A group with no character in the table becomes
 * {@link UNKNOWN_CHAR} — note this is ambiguous with a real `?`, which is the
 * documented cost of using a printable marker.
 */
export function patternToText(pattern: string): string {
	const normalized = normalizePattern(pattern);
	if (normalized === '') return '';

	return normalized
		.split(/\s*\/+\s*|\s{2,}/)
		.map((word) =>
			word
				.split(/\s+/)
				.filter((group) => group !== '')
				.map((group) => charOf(group) ?? UNKNOWN_CHAR)
				.join('')
		)
		.filter((word) => word !== '')
		.join(' ');
}

/**
 * The three thresholds a fist gets judged against, derived from a speed
 * setting (docs/MORSE-REFERENCE.md §4). Each one sits at the midpoint between
 * the two ideal durations it separates:
 *
 * - `ditDahMs` — dit (1u) vs dah (3u): the midpoint is `2u`, and Farnsworth
 *   never touches element timing, so this is always exactly `2 * unitMs`.
 * - `elementCharMs` — intra-character gap (1u, never stretched) vs
 *   inter-character gap (3u, stretched by Farnsworth): using the *actual*
 *   computed durations rather than a fixed `2u` matters here, because under
 *   heavy Farnsworth the real inter-character gap can be far more than 2u.
 * - `charWordMs` — inter-character vs inter-word gap, same reasoning.
 *
 * With no Farnsworth (`effectiveWpm === charWpm`) this collapses to exactly
 * the `2u` / `2u` / `5u` table in MORSE-REFERENCE.
 */
export interface DecodeThresholds {
	readonly ditDahMs: number;
	readonly elementCharMs: number;
	readonly charWordMs: number;
}

export function decodeThresholds(speed: SpeedSettings): DecodeThresholds {
	const d = durationsFor(speed);
	return {
		ditDahMs: (d.ditMs + d.dahMs) / 2,
		elementCharMs: (d.elementGapMs + d.charGapMs) / 2,
		charWordMs: (d.charGapMs + d.wordGapMs) / 2
	};
}

/**
 * `true` when `valueMs` is at least 30% of `thresholdMs` away from it —
 * comfortably on one side. Close calls (within that 30% band) come back
 * `false`: "almost turned into the other thing" is training-relevant
 * information the UI surfaces, not something to hide behind a confident wrong
 * answer.
 */
function isConfident(valueMs: number, thresholdMs: number): boolean {
	return Math.abs(valueMs - thresholdMs) / thresholdMs >= 0.3;
}

function classifyElement(durMs: number, thresholds: DecodeThresholds): '.' | '-' {
	return durMs < thresholds.ditDahMs ? '.' : '-';
}

export interface DecodeOptions {
	/** Fixed speed to decode against. Defaults to {@link DEFAULT_SPEED}. */
	speed?: SpeedSettings;
	/** Not implemented yet — arrives in ROADMAP fase 5. */
	adaptive?: boolean;
}

export interface DecodedChar {
	/** {@link UNKNOWN_CHAR} when the pattern does not exist in the table. */
	char: string;
	pattern: string;
	startMs: number;
	endMs: number;
	/** `false` when some element of this character landed close to a threshold. */
	confident: boolean;
}

const WORD_BREAK: DecodedChar = {
	char: ' ',
	pattern: '',
	startMs: 0,
	endMs: 0,
	confident: true
};

/**
 * Turns measured tone-on/tone-off durations into recognized characters.
 *
 * `events` is the same shape `encodeText` produces — on/off spans in
 * chronological order — which is what makes `decodeTimeline(encodeText(...))`
 * a meaningful round-trip test even before any real fist is involved. Off
 * spans are allowed to arrive in more than one piece (a live keyer may emit
 * several short gap events instead of one long one); durations accumulate
 * until a threshold is crossed.
 *
 * A word gap emits an explicit `{ char: ' ', ... }` entry, mirroring how
 * `encodeText` represents a word break as its own gap — so
 * `decoded.map(d => d.char).join('')` reproduces normalized text directly.
 */
export function decodeTimeline(
	events: readonly TimelineEvent[],
	opts: DecodeOptions = {}
): DecodedChar[] {
	if (opts.adaptive) {
		throw new Error('adaptive decoding is not implemented yet (see docs/ROADMAP.md fase 5)');
	}
	const thresholds = decodeThresholds(opts.speed ?? DEFAULT_SPEED);

	const decoded: DecodedChar[] = [];
	let pattern = '';
	let charStartMs = 0;
	let charEndMs = 0;
	let charConfident = true;
	let pendingGapMs = 0;
	/** What the current run of silence has already triggered, so growing gap
	 *  events (a live keyer may report a gap in several short slices) don't
	 *  close the same character twice or emit two spaces for one gap. */
	let boundary: 'none' | 'char' | 'word' = 'none';

	const finalizeChar = () => {
		if (pattern === '') return;
		decoded.push({
			char: charOf(pattern) ?? UNKNOWN_CHAR,
			pattern,
			startMs: charStartMs,
			endMs: charEndMs,
			confident: charConfident
		});
		pattern = '';
		charConfident = true;
	};

	for (const event of events) {
		if (event.on) {
			if (pattern === '') charStartMs = event.startMs;
			pendingGapMs = 0;
			boundary = 'none';

			const symbol = classifyElement(event.durMs, thresholds);
			pattern += symbol;
			if (!isConfident(event.durMs, thresholds.ditDahMs)) charConfident = false;
			charEndMs = event.startMs + event.durMs;
			continue;
		}

		pendingGapMs += event.durMs;

		if (boundary === 'none' && pattern !== '' && pendingGapMs >= thresholds.charWordMs) {
			finalizeChar();
			decoded.push({ ...WORD_BREAK, startMs: charEndMs, endMs: charEndMs });
			boundary = 'word';
		} else if (boundary === 'none' && pattern !== '' && pendingGapMs >= thresholds.elementCharMs) {
			finalizeChar();
			boundary = 'char';
		} else if (boundary === 'char' && pendingGapMs >= thresholds.charWordMs) {
			decoded.push({ ...WORD_BREAK, startMs: charEndMs, endMs: charEndMs });
			boundary = 'word';
		}
	}

	// No trailing gap needed: whatever tone is still open closes the timeline.
	finalizeChar();
	return decoded;
}
