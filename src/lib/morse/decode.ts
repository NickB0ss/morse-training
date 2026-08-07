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
import { clampSpeed, DEFAULT_SPEED, durationsFor, wpmFromUnitMs, type SpeedSettings } from './timing';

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
	/** Fixed speed to decode against. Ignored when `adaptive` is true. Defaults to {@link DEFAULT_SPEED}. */
	speed?: SpeedSettings;
	/**
	 * Estimate thresholds from the fist itself (`estimateThresholds`) instead
	 * of a fixed speed — for a live decode where the operator's actual WPM
	 * isn't known up front, or drifts across the message.
	 */
	adaptive?: boolean;
}

/** 1D Lloyd's-algorithm k-means. Centroids come back sorted ascending. */
function kmeans1D(values: readonly number[], k: number, iterations = 25): number[] {
	const unique = [...new Set(values)].sort((a, b) => a - b);
	if (unique.length === 0) return [];
	if (unique.length <= k) return unique;

	let centroids = Array.from(
		{ length: k },
		(_, i) => unique[Math.floor((i * (unique.length - 1)) / (k - 1))]
	);

	for (let iter = 0; iter < iterations; iter++) {
		const sums = new Array<number>(k).fill(0);
		const counts = new Array<number>(k).fill(0);
		for (const v of values) {
			let bestI = 0;
			let bestDist = Infinity;
			for (let i = 0; i < k; i++) {
				const d = Math.abs(v - centroids[i]);
				if (d < bestDist) {
					bestDist = d;
					bestI = i;
				}
			}
			sums[bestI] += v;
			counts[bestI] += 1;
		}
		const next = centroids.map((c, i) => (counts[i] === 0 ? c : sums[i] / counts[i]));
		if (next.every((c, i) => c === centroids[i])) {
			centroids = next;
			break;
		}
		centroids = next;
	}
	return centroids.sort((a, b) => a - b);
}

/**
 * Derives {@link DecodeThresholds} straight from a fist's own timing instead
 * of an assumed speed: k=2 1D k-means over the "on" (element) durations
 * separates dits from dahs, and the midpoint between those two cluster
 * centers becomes `ditDahMs` — no `SpeedSettings` involved at all for that
 * threshold.
 *
 * Gaps get the same treatment (k=3, for element/char/word) *only* when
 * there's enough distinct gap data to trust — fewer than 3 distinct
 * durations means the message hasn't produced a char gap, a word gap, or
 * both yet, and clustering noise into 3 buckets would invent structure that
 * isn't there. In that case, `elementCharMs`/`charWordMs` fall back to the
 * standard 3u/7u ratios (no Farnsworth assumed) derived from the dit
 * cluster's center via `wpmFromUnitMs` + `durationsFor`, the same round-trip
 * `analysis.ts` uses to turn a measured unit back into thresholds — never a
 * hardcoded `3 * unitMs`.
 *
 * Durations of 0 (keyboard bounce, a duplicate timestamp) are dropped before
 * clustering, same reasoning as `analysis.ts`'s guard on `wpmFromUnitMs`.
 */
export function estimateThresholds(events: readonly TimelineEvent[]): DecodeThresholds {
	const onDurations = events.filter((e) => e.on && e.durMs > 0).map((e) => e.durMs);
	const offDurations = events.filter((e) => !e.on && e.durMs > 0).map((e) => e.durMs);

	if (onDurations.length < 2) return decodeThresholds(DEFAULT_SPEED);

	const [ditCentroid, dahCentroid] = kmeans1D(onDurations, 2);
	const ditDahMs = dahCentroid === undefined ? decodeThresholds(DEFAULT_SPEED).ditDahMs : (ditCentroid + dahCentroid) / 2;
	const unitMs = ditCentroid;

	let elementCharMs: number;
	let charWordMs: number;
	if (new Set(offDurations).size >= 3) {
		const [g1, g2, g3] = kmeans1D(offDurations, 3);
		elementCharMs = (g1 + g2) / 2;
		charWordMs = (g2 + g3) / 2;
	} else {
		const wpm = wpmFromUnitMs(unitMs);
		const fallback = decodeThresholds(clampSpeed({ charWpm: wpm, effectiveWpm: wpm }));
		elementCharMs = fallback.elementCharMs;
		charWordMs = fallback.charWordMs;
	}

	return { ditDahMs, elementCharMs, charWordMs };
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
	const thresholds = opts.adaptive
		? estimateThresholds(events)
		: decodeThresholds(opts.speed ?? DEFAULT_SPEED);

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
