/**
 * International Morse Code (ITU-R M.1677-1) plus the prosigns and
 * punctuation that show up in real on-air traffic.
 *
 * Everything downstream derives from these two tables, so this is the only
 * place a character's pattern is written down.
 */

/** A single keyed element. */
export type Element = 'dit' | 'dah';

export type CharacterKind = 'letter' | 'digit' | 'punctuation' | 'prosign';

export interface MorseCharacter {
	/** What you type / what gets displayed. Prosigns use `<AR>` style. */
	readonly char: string;
	/** Pattern in dots and dashes, e.g. `".-"`. */
	readonly pattern: string;
	readonly kind: CharacterKind;
	/** Human name, used by the reference page. */
	readonly name?: string;
}

export const CHARACTERS: readonly MorseCharacter[] = [
	// Letters
	{ char: 'A', pattern: '.-', kind: 'letter' },
	{ char: 'B', pattern: '-...', kind: 'letter' },
	{ char: 'C', pattern: '-.-.', kind: 'letter' },
	{ char: 'D', pattern: '-..', kind: 'letter' },
	{ char: 'E', pattern: '.', kind: 'letter' },
	{ char: 'F', pattern: '..-.', kind: 'letter' },
	{ char: 'G', pattern: '--.', kind: 'letter' },
	{ char: 'H', pattern: '....', kind: 'letter' },
	{ char: 'I', pattern: '..', kind: 'letter' },
	{ char: 'J', pattern: '.---', kind: 'letter' },
	{ char: 'K', pattern: '-.-', kind: 'letter' },
	{ char: 'L', pattern: '.-..', kind: 'letter' },
	{ char: 'M', pattern: '--', kind: 'letter' },
	{ char: 'N', pattern: '-.', kind: 'letter' },
	{ char: 'O', pattern: '---', kind: 'letter' },
	{ char: 'P', pattern: '.--.', kind: 'letter' },
	{ char: 'Q', pattern: '--.-', kind: 'letter' },
	{ char: 'R', pattern: '.-.', kind: 'letter' },
	{ char: 'S', pattern: '...', kind: 'letter' },
	{ char: 'T', pattern: '-', kind: 'letter' },
	{ char: 'U', pattern: '..-', kind: 'letter' },
	{ char: 'V', pattern: '...-', kind: 'letter' },
	{ char: 'W', pattern: '.--', kind: 'letter' },
	{ char: 'X', pattern: '-..-', kind: 'letter' },
	{ char: 'Y', pattern: '-.--', kind: 'letter' },
	{ char: 'Z', pattern: '--..', kind: 'letter' },

	// Digits
	{ char: '1', pattern: '.----', kind: 'digit' },
	{ char: '2', pattern: '..---', kind: 'digit' },
	{ char: '3', pattern: '...--', kind: 'digit' },
	{ char: '4', pattern: '....-', kind: 'digit' },
	{ char: '5', pattern: '.....', kind: 'digit' },
	{ char: '6', pattern: '-....', kind: 'digit' },
	{ char: '7', pattern: '--...', kind: 'digit' },
	{ char: '8', pattern: '---..', kind: 'digit' },
	{ char: '9', pattern: '----.', kind: 'digit' },
	{ char: '0', pattern: '-----', kind: 'digit' },

	// Punctuation
	{ char: '.', pattern: '.-.-.-', kind: 'punctuation', name: 'ponto final' },
	{ char: ',', pattern: '--..--', kind: 'punctuation', name: 'vírgula' },
	{ char: '?', pattern: '..--..', kind: 'punctuation', name: 'interrogação' },
	{ char: "'", pattern: '.----.', kind: 'punctuation', name: 'apóstrofo' },
	{ char: '!', pattern: '-.-.--', kind: 'punctuation', name: 'exclamação' },
	{ char: '/', pattern: '-..-.', kind: 'punctuation', name: 'barra' },
	{ char: '(', pattern: '-.--.', kind: 'punctuation', name: 'abre parêntese' },
	{ char: ')', pattern: '-.--.-', kind: 'punctuation', name: 'fecha parêntese' },
	{ char: '&', pattern: '.-...', kind: 'punctuation', name: 'e comercial' },
	{ char: ':', pattern: '---...', kind: 'punctuation', name: 'dois pontos' },
	{ char: ';', pattern: '-.-.-.', kind: 'punctuation', name: 'ponto e vírgula' },
	{ char: '=', pattern: '-...-', kind: 'punctuation', name: 'igual / separador' },
	{ char: '+', pattern: '.-.-.', kind: 'punctuation', name: 'mais' },
	{ char: '-', pattern: '-....-', kind: 'punctuation', name: 'hífen' },
	{ char: '_', pattern: '..--.-', kind: 'punctuation', name: 'underline' },
	{ char: '"', pattern: '.-..-.', kind: 'punctuation', name: 'aspas' },
	{ char: '$', pattern: '...-..-', kind: 'punctuation', name: 'cifrão' },
	{ char: '@', pattern: '.--.-.', kind: 'punctuation', name: 'arroba' },

	// Prosigns — sent as one unbroken character (no intra-character gap widening).
	{ char: '<AR>', pattern: '.-.-.', kind: 'prosign', name: 'fim da mensagem' },
	{ char: '<AS>', pattern: '.-...', kind: 'prosign', name: 'aguarde' },
	{ char: '<BT>', pattern: '-...-', kind: 'prosign', name: 'separador de parágrafo' },
	{ char: '<KN>', pattern: '-.--.', kind: 'prosign', name: 'transmita só você' },
	{ char: '<SK>', pattern: '...-.-', kind: 'prosign', name: 'fim do contato' },
	{ char: '<SOS>', pattern: '...---...', kind: 'prosign', name: 'socorro' },
	{ char: '<HH>', pattern: '........', kind: 'prosign', name: 'erro / apague' }
];

/** Character (uppercase) -> pattern. Prosigns included under their `<XX>` key. */
export const CHAR_TO_PATTERN: ReadonlyMap<string, string> = new Map(
	CHARACTERS.map((c) => [c.char, c.pattern])
);

/**
 * Pattern -> character. Several prosigns share a pattern with a punctuation
 * mark (`<AR>` and `+` are both `.-.-.`), so the first entry in CHARACTERS
 * wins and prosigns never shadow the printable character.
 */
export const PATTERN_TO_CHAR: ReadonlyMap<string, string> = (() => {
	const map = new Map<string, string>();
	for (const c of CHARACTERS) {
		if (!map.has(c.pattern)) map.set(c.pattern, c.char);
	}
	return map;
})();

/**
 * Koch method order: characters are introduced in this sequence, one at a
 * time, only once the previous set is copied reliably. The order front-loads
 * sounds that are maximally distinct from each other.
 */
export const KOCH_ORDER: readonly string[] = [
	'K', 'M', 'R', 'S', 'U', 'A', 'P', 'T', 'L', 'O',
	'W', 'I', '.', 'N', 'J', 'E', 'F', '0', 'Y', ',',
	'V', 'G', '5', '/', 'Q', '9', 'Z', 'H', '3', '8',
	'B', '?', '4', '2', '7', 'C', '1', 'D', '6', 'X'
];

export function patternOf(char: string): string | undefined {
	return CHAR_TO_PATTERN.get(char.toUpperCase());
}

export function charOf(pattern: string): string | undefined {
	return PATTERN_TO_CHAR.get(pattern);
}

/** Elements of a character, e.g. `"A"` -> `['dit', 'dah']`. */
export function elementsOf(char: string): Element[] | undefined {
	const pattern = patternOf(char);
	if (pattern === undefined) return undefined;
	return [...pattern].map((s) => (s === '.' ? 'dit' : 'dah'));
}
