/**
 * Content generators for drills. Everything here takes a `seed` and uses its
 * own PRNG instead of `Math.random()` — a generator test has to be
 * deterministic, and `Math.random()` cannot be replayed.
 *
 * Mandatory filter (RF-3.1): never generate a character outside `charset`.
 * `commonWords`, `callsigns` and `qsoScript` drop whatever whole word doesn't
 * fit the active set rather than emit a partial or substituted one — a
 * learner three characters into Koch will mostly get silence back from these,
 * and that is the correct, intended behavior: this content is "conteúdo
 * avançado" for a reason, not a fallback for early drills.
 */

import { CHARACTERS } from './alphabet';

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

function inCharset(word: string, set: ReadonlySet<string>): boolean {
	for (const ch of word) if (!set.has(ch)) return false;
	return true;
}

function pick(rng: () => number, options: readonly string[]): string {
	return options[Math.floor(rng() * options.length)];
}

/** Picks the first fitting word from a pool already filtered to `set`; `undefined` if none fit. */
function pickFiltered(
	rng: () => number,
	words: readonly string[],
	set: ReadonlySet<string>
): string | undefined {
	const pool = words.filter((w) => inCharset(w, set));
	return pool.length === 0 ? undefined : pick(rng, pool);
}

/** ~150 short, common English words — the pool `commonWords` filters down per charset. */
const COMMON_WORDS: readonly string[] = [
	'THE', 'AND', 'FOR', 'ARE', 'BUT', 'NOT', 'YOU', 'ALL', 'CAN', 'HER',
	'WAS', 'ONE', 'OUR', 'OUT', 'DAY', 'GET', 'HAS', 'HIM', 'HIS', 'HOW',
	'MAN', 'NEW', 'NOW', 'OLD', 'SEE', 'TWO', 'WAY', 'WHO', 'BOY', 'DID',
	'ITS', 'LET', 'PUT', 'SAY', 'SHE', 'TOO', 'USE', 'DAD', 'MOM', 'RUN',
	'YES', 'YET', 'BIG', 'RED', 'SUN', 'SIT', 'TOP', 'CAR', 'CAT', 'DOG',
	'ABOUT', 'AFTER', 'AGAIN', 'BEING', 'COULD', 'EVERY', 'FIRST', 'FOUND',
	'GREAT', 'HOUSE', 'LARGE', 'LEARN', 'NEVER', 'OTHER', 'PLACE', 'RIGHT',
	'SMALL', 'SOUND', 'STILL', 'STUDY', 'THEIR', 'THERE', 'THESE', 'THING',
	'THINK', 'THREE', 'WATER', 'WHERE', 'WHICH', 'WORLD', 'WOULD', 'WRITE',
	'ABOVE', 'AGAIN', 'BELOW', 'CLOSE', 'EARLY', 'GOING', 'HEARD', 'HELLO',
	'LIGHT', 'MONEY', 'NIGHT', 'NORTH', 'PAPER', 'RADIO', 'RIVER', 'SOUTH',
	'TABLE', 'THANK', 'TODAY', 'UNTIL', 'WHILE', 'YOUNG', 'ANIMAL', 'ANOTHER',
	'BECAUSE', 'BETWEEN', 'DIFFERENT', 'FAMILY', 'FRIEND', 'GENERAL', 'IMPORTANT',
	'LETTER', 'MORNING', 'MOUNTAIN', 'NATION', 'NUMBER', 'PEOPLE', 'PICTURE',
	'PROBLEM', 'QUESTION', 'SCHOOL', 'SEVERAL', 'STATION', 'SUBJECT', 'SYSTEM',
	'THOUGHT', 'THROUGH', 'TOGETHER', 'COUNTRY', 'EXAMPLE'
];

/**
 * Common English words, filtered by charset, joined with a space until the
 * accumulated length reaches `count` — matching `count`'s meaning for
 * `randomChars`/`randomGroups`, but rounded up to whole words instead of
 * cutting one mid-word.
 */
export function commonWords(opts: GeneratorOptions): string {
	if (opts.count <= 0) return '';
	const set = new Set(opts.charset);
	const pool = COMMON_WORDS.filter((w) => inCharset(w, set));
	if (pool.length === 0) return '';

	const rng = rngFor(opts.seed);
	const words: string[] = [];
	let total = 0;
	while (total < opts.count) {
		const word = pick(rng, pool);
		words.push(word);
		total += word.length;
	}
	return words.join(' ');
}

/**
 * Amateur-radio-shaped callsigns (letter + digit + 1-3 letter suffix, e.g.
 * `W4AB`), filtered by charset. Both a letter and a digit have to be
 * unlocked for any callsign to be possible at all — early Koch users get ''.
 */
export function callsigns(opts: GeneratorOptions): string {
	if (opts.count <= 0) return '';
	const letters = opts.charset.filter((c) => /[A-Z]/.test(c));
	const digits = opts.charset.filter((c) => /[0-9]/.test(c));
	if (letters.length === 0 || digits.length === 0) return '';

	const rng = rngFor(opts.seed);
	const calls: string[] = [];
	let total = 0;
	while (total < opts.count) {
		const call = genCallsign(rng, letters, digits);
		calls.push(call);
		total += call.length;
	}
	return calls.join(' ');
}

function genCallsign(rng: () => number, letters: readonly string[], digits: readonly string[]): string {
	let call = pick(rng, letters) + pick(rng, digits);
	const suffixLen = 1 + Math.floor(rng() * 3);
	for (let i = 0; i < suffixLen; i++) call += pick(rng, letters);
	return call;
}

const QSO_NAMES: readonly string[] = ['JOHN', 'MARY', 'MIKE', 'ANNA', 'PAUL', 'KATE', 'TOM', 'JOSE', 'ERIK', 'ANA'];
const QSO_CITIES: readonly string[] = ['LONDON', 'BERLIN', 'TOKYO', 'MADRID', 'PARIS', 'ROME', 'OSLO', 'LIMA', 'DELHI'];
const QSO_RST: readonly string[] = ['599', '579', '559', '339'];
/** Full letter + digit set — `qsoScript`'s default charset when the caller doesn't pass one. */
const QSO_DEFAULT_CHARSET: readonly string[] = CHARACTERS.filter(
	(c) => c.kind === 'letter' || c.kind === 'digit'
).map((c) => c.char);

function qsoTokens(call1: string, call2: string, name: string | undefined, qth: string | undefined, rst: string): string[] {
	const tokens = [
		'CQ', 'CQ', 'CQ', 'DE', call1, call1, 'K',
		call1, 'DE', call2, call2, 'K',
		call2, 'DE', call1, 'GM', 'OM', 'UR', 'RST', rst, rst
	];
	if (name) tokens.push('NAME', name, name);
	if (qth) tokens.push('QTH', qth, qth);
	tokens.push('HW', call2, 'DE', call1, 'K');
	tokens.push(call1, 'DE', call2, 'R', 'TNX', 'FER', 'RPRT', 'UR', 'RST', rst, rst);
	if (name) tokens.push('HR', 'NAME', name, name);
	if (qth) tokens.push('ES', 'QTH', qth, qth);
	tokens.push('HW', call1, 'DE', call2, 'K');
	tokens.push(call2, 'DE', call1, 'FB', 'TNX', 'FER', 'QSO', '73', 'GL');
	tokens.push(call2, 'DE', call1, 'SK');
	return tokens;
}

/**
 * A short, realistic simulated QSO: CQ call, exchange of signal report, name
 * and QTH (RF-3.1), using standard Q codes and abbreviations (RF-6.3's `?`
 * is dropped from `HW?` — it is punctuation the charset may not carry, and
 * the word survives as plain `HW` either way). No `count`: the script is a
 * fixed exchange, not an arbitrary-length stream.
 */
export function qsoScript(opts: { charset?: readonly string[]; seed?: number } = {}): string {
	const charset = opts.charset ?? QSO_DEFAULT_CHARSET;
	const set = new Set(charset);
	const rng = rngFor(opts.seed);

	const letters = charset.filter((c) => /[A-Z]/.test(c));
	const digits = charset.filter((c) => /[0-9]/.test(c));
	if (letters.length === 0 || digits.length === 0) return '';

	const call1 = genCallsign(rng, letters, digits);
	const call2 = genCallsign(rng, letters, digits);
	const name = pickFiltered(rng, QSO_NAMES, set);
	const qth = pickFiltered(rng, QSO_CITIES, set);
	const rst = pickFiltered(rng, QSO_RST, set);
	if (!rst) return '';

	return qsoTokens(call1, call2, name, qth, rst)
		.filter((tok) => inCharset(tok, set))
		.join(' ');
}
