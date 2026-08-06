/**
 * Straight key / paddle input from the keyboard.
 *
 * Obligations (ARCHITECTURE D-1, SPEC RNF-1): timestamps come from
 * `event.timeStamp`, never `Date.now()`; OS auto-repeat (`event.repeat`) is
 * discarded so holding a key down doesn't replay `down` every ~30 ms;
 * `preventDefault` stops the bound keys from scrolling the page or doing
 * whatever else the browser default is; and losing window focus releases
 * every held key, or an alt-tab in the middle of a dah leaves the tone
 * stuck on forever.
 */

export interface KeyBinding {
	/** `KeyboardEvent.code` for the straight key. */
	straight: string;
	/** `KeyboardEvent.code` for the dit paddle. */
	ditPaddle: string;
	/** `KeyboardEvent.code` for the dah paddle. */
	dahPaddle: string;
}

export const DEFAULT_KEY_BINDING: KeyBinding = {
	straight: 'Space',
	ditPaddle: 'Comma',
	dahPaddle: 'Period'
};

export type KeyName = 'straight' | 'dit' | 'dah';

export interface KeySource {
	attach(target: Window | HTMLElement): void;
	detach(): void;
	onDown?: (key: KeyName, timeMs: number) => void;
	onUp?: (key: KeyName, timeMs: number) => void;
}

/** Creates a {@link KeySource} driven by `keydown`/`keyup` on `bindings`. */
export function createKeyboardSource(bindings: KeyBinding): KeySource {
	let target: Window | HTMLElement | undefined;
	const held = new Set<KeyName>();

	function codeToKey(code: string): KeyName | undefined {
		if (code === bindings.straight) return 'straight';
		if (code === bindings.ditPaddle) return 'dit';
		if (code === bindings.dahPaddle) return 'dah';
		return undefined;
	}

	function onKeyDown(e: Event) {
		const ev = e as KeyboardEvent;
		if (ev.repeat) return;
		const key = codeToKey(ev.code);
		if (!key) return;
		ev.preventDefault();
		if (held.has(key)) return;
		held.add(key);
		source.onDown?.(key, ev.timeStamp);
	}

	function onKeyUp(e: Event) {
		const ev = e as KeyboardEvent;
		const key = codeToKey(ev.code);
		if (!key) return;
		ev.preventDefault();
		if (!held.delete(key)) return;
		source.onUp?.(key, ev.timeStamp);
	}

	function onBlur(e: Event) {
		const timeMs = e.timeStamp;
		for (const key of held) source.onUp?.(key, timeMs);
		held.clear();
	}

	const source: KeySource = {
		attach(t) {
			target = t;
			target.addEventListener('keydown', onKeyDown);
			target.addEventListener('keyup', onKeyUp);
			// Always the window, regardless of `target`: focus is a window-level
			// concept, and this is the only reliable "the key can't be up anymore"
			// signal a browser gives us.
			window.addEventListener('blur', onBlur);
		},
		detach() {
			target?.removeEventListener('keydown', onKeyDown);
			target?.removeEventListener('keyup', onKeyUp);
			window.removeEventListener('blur', onBlur);
			target = undefined;
			held.clear();
		}
	};

	return source;
}
