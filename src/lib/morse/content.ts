/**
 * Content generators for drills. Everything here takes a `seed` and uses its
 * own PRNG instead of `Math.random()` — a generator test has to be
 * deterministic, and `Math.random()` cannot be replayed.
 */

export interface GeneratorOptions {
	/** Characters allowed to appear. */
	charset: readonly string[];
	/** How many characters to generate, before any grouping. */
	count: number;
	/** Reproducibility for tests; omit for real randomness. */
	seed?: number;
}

/** mulberry32 — small, fast, and good enough for drill content, not crypto. */
function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function rngFor(seed: number | undefined): () => number {
	return seed === undefined ? Math.random : mulberry32(seed);
}

/** `count` characters drawn uniformly at random from `charset`. */
export function randomChars(opts: GeneratorOptions): string {
	if (opts.charset.length === 0 || opts.count <= 0) return '';
	const rng = rngFor(opts.seed);
	let out = '';
	for (let i = 0; i < opts.count; i++) {
		out += opts.charset[Math.floor(rng() * opts.charset.length)];
	}
	return out;
}

/**
 * `count` random characters, chunked into groups (5 by default) and
 * separated by a single space — the classic copy-training layout.
 */
export function randomGroups(opts: GeneratorOptions & { groupSize?: number }): string {
	const groupSize = opts.groupSize ?? 5;
	const chars = randomChars(opts);
	const groups: string[] = [];
	for (let i = 0; i < chars.length; i += groupSize) {
		groups.push(chars.slice(i, i + groupSize));
	}
	return groups.join(' ');
}
