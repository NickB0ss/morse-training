/**
 * Text -> timeline.
 *
 * The output is plain data in milliseconds: a list of tone-on / tone-off
 * intervals. Whoever plays it — the `AudioContext`, a unit test, or a future
 * visualiser — is somebody else's problem (ARCHITECTURE §3.1).
 */

import { CHAR_TO_PATTERN } from './alphabet';
import { durationsFor, type SpeedSettings } from './timing';

/** Separator between characters in a pattern string. */
export const PATTERN_CHAR_SEPARATOR = ' ';
/** Separator between words in a pattern string: `.... .. / -- --`. */
export const PATTERN_WORD_SEPARATOR = ' / ';

export interface TimelineEvent {
	/** `true` = tone on, `false` = silence. */
	readonly on: boolean;
	/** Start, relative to the beginning of the timeline. */
	readonly startMs: number;
	readonly durMs: number;
}

/** One character of the normalized text, with the span it occupies. */
export interface EncodedChar {
	/** `'A'`, `'7'`, `'<AR>'`. */
	readonly char: string;
	readonly pattern: string;
	readonly startMs: number;
	/** End of the last element — the gap that follows is not included. */
	readonly endMs: number;
}

export interface Timeline {
	readonly events: readonly TimelineEvent[];
	readonly totalMs: number;
	/**
	 * Index into {@link Timeline.chars} for each event, so the UI can highlight
	 * the character being played and errors can be lined up against it.
	 *
	 * Silence is attributed to the character it belongs to: an intra-character
	 * gap to its own character, and an inter-character or inter-word gap to the
	 * character that *precedes* it.
	 */
	readonly charIndexAt: readonly number[];
	/** The characters actually sent, in order. */
	readonly chars: readonly EncodedChar[];
	/** Normalized text: uppercase, single spaces, unknown characters dropped. */
	readonly text: string;
	/** Anything the table does not know, reported instead of silently dropped. */
	readonly unknown: readonly string[];
}

const EMPTY_TIMELINE: Timeline = {
	events: [],
	totalMs: 0,
	charIndexAt: [],
	chars: [],
	text: '',
	unknown: []
};

/** A word break; anything else is a key of `CHAR_TO_PATTERN`. */
const WORD_BREAK = ' ';

interface Tokens {
	tokens: string[];
	unknown: string[];
}

/**
 * Splits text into characters the table knows about, plus word breaks.
 *
 * Runs of whitespace collapse into a single break, leading and trailing breaks
 * are dropped, and `<AR>`-style prosigns are read as one token.
 */
function tokenize(text: string): Tokens {
	const upper = text.toUpperCase();
	const tokens: string[] = [];
	const unknown: string[] = [];
	let pendingBreak = false;

	for (let i = 0; i < upper.length; i++) {
		const char = upper[i];

		if (/\s/.test(char)) {
			// Only a break *between* characters counts, so it is held back
			// until something is actually emitted after it.
			if (tokens.length > 0) pendingBreak = true;
			continue;
		}

		let token = char;
		if (char === '<') {
			const close = upper.indexOf('>', i);
			if (close > i) token = upper.slice(i, close + 1);
		}

		if (!CHAR_TO_PATTERN.has(token)) {
			unknown.push(token);
			i += token.length - 1;
			continue;
		}

		if (pendingBreak) {
			tokens.push(WORD_BREAK);
			pendingBreak = false;
		}
		tokens.push(token);
		i += token.length - 1;
	}

	return { tokens, unknown };
}

/** Normalized text as it will be sent: `'  hi   om '` -> `'HI OM'`. */
export function normalizeText(text: string): string {
	return tokenize(text).tokens.join('');
}

/** `'HI'` -> `'.... ..'`, `'HI OM'` -> `'.... .. / -- --'`. */
export function textToPattern(text: string): string {
	const { tokens } = tokenize(text);
	let out = '';
	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i];
		if (token === WORD_BREAK) {
			out += PATTERN_WORD_SEPARATOR;
			continue;
		}
		if (i > 0 && tokens[i - 1] !== WORD_BREAK) out += PATTERN_CHAR_SEPARATOR;
		out += CHAR_TO_PATTERN.get(token);
	}
	return out;
}

/**
 * Turns text into a playable timeline at the given speed.
 *
 * Note that the 3 unit inter-character gap already *includes* the 1 unit gap
 * that would follow the last element, so a single gap is emitted between
 * characters — never 1u + 3u (MORSE-REFERENCE §1).
 */
export function encodeText(text: string, speed: SpeedSettings): Timeline {
	const { tokens, unknown } = tokenize(text);
	if (tokens.length === 0) return { ...EMPTY_TIMELINE, unknown };

	const d = durationsFor(speed);
	const events: TimelineEvent[] = [];
	const charIndexAt: number[] = [];
	const chars: EncodedChar[] = [];
	let atMs = 0;
	let pendingGapMs = 0;

	const push = (on: boolean, durMs: number, charIndex: number) => {
		events.push({ on, startMs: atMs, durMs });
		charIndexAt.push(charIndex);
		atMs += durMs;
	};

	for (const token of tokens) {
		if (token === WORD_BREAK) {
			pendingGapMs = d.wordGapMs;
			continue;
		}

		const pattern = CHAR_TO_PATTERN.get(token) as string;
		const index = chars.length;

		if (pendingGapMs > 0) {
			// The gap closes the previous character, so it belongs to it.
			push(false, pendingGapMs, index - 1);
			pendingGapMs = 0;
		}

		const startMs = atMs;
		for (let i = 0; i < pattern.length; i++) {
			if (i > 0) push(false, d.elementGapMs, index);
			push(true, pattern[i] === '.' ? d.ditMs : d.dahMs, index);
		}

		chars.push({ char: token, pattern, startMs, endMs: atMs });
		pendingGapMs = d.charGapMs;
	}

	// No trailing gap: the timeline ends when the last tone ends.
	return { events, totalMs: atMs, charIndexAt, chars, text: tokens.join(''), unknown };
}

/** Single character, including prosigns: `encodeChar('<AR>', speed)`. */
export function encodeChar(char: string, speed: SpeedSettings): Timeline {
	return encodeText(char, speed);
}
