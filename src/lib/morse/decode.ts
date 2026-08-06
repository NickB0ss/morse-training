/**
 * Pattern -> text.
 *
 * This is the deterministic half of decoding: dots and dashes that are already
 * separated into characters. Turning *measured durations* from a human fist
 * into characters is `decodeTimeline`, which is a different problem with
 * different failure modes, and arrives with the keyer (ROADMAP fase 2).
 */

import { charOf } from './alphabet';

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
