/**
 * Fist analysis: measured keying -> where it deviates from the ideal shape,
 * and by how much.
 *
 * ROADMAP fase 3. Pure math over `KeyedElement[]` — no timers, no DOM.
 */

import type { KeyedElement } from './keyer';
import { DEFAULT_SPEED, durationsFor, wpmFromUnitMs, type SpeedSettings } from './timing';
import { decodeThresholds } from './decode';

export interface ElementStats {
	meanMs: number;
	stdDevMs: number;
	count: number;
	/** Deviation from the ideal duration: 1.0 is perfect. */
	ratioToIdeal: number;
}

export interface Diagnostic {
	severity: 'info' | 'warn' | 'error';
	/** Natural-language message, e.g. "seus dahs estão curtos: 2.3:1 em vez de 3:1". */
	message: string;
	metric: string;
}

export interface FistAnalysis {
	dit: ElementStats;
	dah: ElementStats;
	/** Ideal 3.0. Defaults to 3.0 (no defect signaled) when either side has no data. */
	dahDitRatio: number;
	elementGap: ElementStats;
	charGap: ElementStats;
	wordGap: ElementStats;
	estimatedWpm: number;
	consistencyScore: number;
	diagnostics: Diagnostic[];
}

function mean(values: readonly number[]): number {
	return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function clamp01(v: number): number {
	return Math.min(Math.max(v, 0), 1);
}

const NEUTRAL_STATS: ElementStats = { meanMs: 0, stdDevMs: 0, count: 0, ratioToIdeal: 1 };

function statsOf(values: readonly number[], idealMs: number): ElementStats {
	if (values.length === 0) return NEUTRAL_STATS;
	const meanMs = mean(values);
	const variance = mean(values.map((v) => (v - meanMs) ** 2));
	return {
		meanMs,
		stdDevMs: Math.sqrt(variance),
		count: values.length,
		ratioToIdeal: idealMs > 0 ? meanMs / idealMs : 1
	};
}

/**
 * The unit implied by the fist itself: the mean dit duration, or a third of
 * the mean dah duration when no dit was sent. Falls back to `DEFAULT_SPEED`'s
 * unit only when the fist has neither (guarded by the caller's length check).
 */
function estimateUnitMs(elements: readonly KeyedElement[]): number {
	// A zero (or negative, from a malformed timestamp pair) duration isn't a
	// dit that ran fast — it carries no timing information at all, and
	// feeding it in would divide the derived WPM by zero downstream.
	const dits = elements.filter((e) => e.element === 'dit' && e.durMs > 0).map((e) => e.durMs);
	if (dits.length > 0) return mean(dits);
	const dahs = elements.filter((e) => e.element === 'dah' && e.durMs > 0).map((e) => e.durMs);
	if (dahs.length > 0) return mean(dahs) / 3;
	return durationsFor(DEFAULT_SPEED).unitMs;
}

/**
 * When no target `speed` is given, the ideal is derived from the fist's own
 * unit (dit-implied), with no Farnsworth stretch assumed — so the user is
 * scored on internal consistency (does a dah actually run 3x a dit? does a
 * char gap actually run 3x that same unit?), not on hitting an external WPM
 * target (MODULES.md `analyzeFist`).
 */
function resolveIdealSpeed(elements: readonly KeyedElement[], speed?: SpeedSettings): SpeedSettings {
	if (speed) return speed;
	const charWpm = wpmFromUnitMs(estimateUnitMs(elements));
	return { charWpm, effectiveWpm: charWpm };
}

const WEIGHTS = {
	dit: 0.25,
	dah: 0.25,
	elementGap: 0.2,
	charGap: 0.2,
	wordGap: 0.1
} as const;

/**
 * `docs/MORSE-REFERENCE.md#5`: `p = clamp((e - 0.10) / 0.40, 0, 1)`, weighted
 * sum subtracted from 100. Categories with no samples (e.g. a fist with no
 * dahs yet) are dropped from the sum and the remaining weights renormalized,
 * rather than silently counted as a perfect 0 penalty — a short fist
 * shouldn't score 100 just because most categories are empty.
 */
function consistencyScoreOf(stats: Record<keyof typeof WEIGHTS, ElementStats>): number {
	let weightedPenalty = 0;
	let totalWeight = 0;
	for (const key of Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]) {
		const stat = stats[key];
		if (stat.count === 0) continue;
		const e = Math.abs(stat.ratioToIdeal - 1);
		const p = clamp01((e - 0.1) / 0.4);
		weightedPenalty += WEIGHTS[key] * p;
		totalWeight += WEIGHTS[key];
	}
	if (totalWeight === 0) return 100;
	return 100 * (1 - weightedPenalty / totalWeight);
}

function buildDiagnostics(
	dit: ElementStats,
	dahDitRatio: number,
	charGap: ElementStats,
	wordGap: ElementStats
): Diagnostic[] {
	const diagnostics: Diagnostic[] = [];

	if (dahDitRatio < 2.7) {
		diagnostics.push({
			severity: 'warn',
			metric: 'dahDitRatio',
			message: `seus dahs estão curtos: ${dahDitRatio.toFixed(1)}:1 em vez de 3:1`
		});
	} else if (dahDitRatio > 3.3) {
		diagnostics.push({
			severity: 'warn',
			metric: 'dahDitRatio',
			message: `seus dahs estão longos: ${dahDitRatio.toFixed(1)}:1 em vez de 3:1`
		});
	}

	if (dit.count > 0 && dit.meanMs > 0 && dit.stdDevMs / dit.meanMs > 0.2) {
		diagnostics.push({
			severity: 'warn',
			metric: 'dit.stdDev',
			message: 'duração dos dits irregular — foque em manter o ritmo'
		});
	}

	if (charGap.count > 0 && charGap.ratioToIdeal < 0.8) {
		diagnostics.push({
			severity: 'warn',
			metric: 'charGap.ratioToIdeal',
			message: 'pouco espaço entre caracteres: as letras se fundem'
		});
	} else if (charGap.count > 0 && charGap.ratioToIdeal > 1.5) {
		diagnostics.push({
			severity: 'warn',
			metric: 'charGap.ratioToIdeal',
			message: 'espaço demais entre caracteres — parece pausa de palavra'
		});
	}

	if (wordGap.count > 0 && wordGap.ratioToIdeal < 0.7) {
		diagnostics.push({
			severity: 'warn',
			metric: 'wordGap.ratioToIdeal',
			message: 'palavras coladas: separe com 7 unidades'
		});
	}

	return diagnostics;
}

/**
 * Turns a run of keyed elements into `FistAnalysis`. `speed` fixes the ideal
 * durations to score against; omit it to score against the fist's own
 * implied unit instead (see {@link resolveIdealSpeed}).
 */
export function analyzeFist(elements: readonly KeyedElement[], speed?: SpeedSettings): FistAnalysis {
	if (elements.length === 0) {
		throw new RangeError('analyzeFist requires at least one element');
	}

	const idealSpeed = resolveIdealSpeed(elements, speed);
	const d = durationsFor(idealSpeed);
	const thresholds = decodeThresholds(idealSpeed);

	const ditDurs: number[] = [];
	const dahDurs: number[] = [];
	const elementGaps: number[] = [];
	const charGaps: number[] = [];
	const wordGaps: number[] = [];

	for (const el of elements) {
		(el.element === 'dit' ? ditDurs : dahDurs).push(el.durMs);

		// Reuses decode.ts's own char/word midpoint rather than inventing a
		// second boundary rule (same reasoning keyer.ts already leans on). One
		// side effect: a word gap that ran noticeably short lands below this
		// midpoint and is counted as an elongated char gap instead — which is
		// the honest call, since duration alone can't distinguish "short word
		// gap" from "long char gap" once it's that close to the char ideal.
		if (el.gapBeforeMs <= 0) continue;
		if (el.gapBeforeMs < thresholds.elementCharMs) elementGaps.push(el.gapBeforeMs);
		else if (el.gapBeforeMs < thresholds.charWordMs) charGaps.push(el.gapBeforeMs);
		else wordGaps.push(el.gapBeforeMs);
	}

	const dit = statsOf(ditDurs, d.ditMs);
	const dah = statsOf(dahDurs, d.dahMs);
	const elementGap = statsOf(elementGaps, d.elementGapMs);
	const charGap = statsOf(charGaps, d.charGapMs);
	const wordGap = statsOf(wordGaps, d.wordGapMs);
	const dahDitRatio = dit.count > 0 && dah.count > 0 ? dah.meanMs / dit.meanMs : 3.0;

	return {
		dit,
		dah,
		dahDitRatio,
		elementGap,
		charGap,
		wordGap,
		estimatedWpm: wpmFromUnitMs(estimateUnitMs(elements)),
		consistencyScore: consistencyScoreOf({ dit, dah, elementGap, charGap, wordGap }),
		diagnostics: buildDiagnostics(dit, dahDitRatio, charGap, wordGap)
	};
}
