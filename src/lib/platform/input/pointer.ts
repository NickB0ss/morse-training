/**
 * Single-surface pointer/touch input from mouse or touch, for keying on
 * mobile where there is no keyboard (RF-4.6). Same `KeySource` contract as
 * `platform/input/keyboard.ts` — the keyer downstream does not know or care
 * which one produced the `down`/`up`.
 *
 * A single {@link createPointerSource} only ever reports `'straight'`,
 * regardless of what a caller wires it up to mean — two independent contact
 * points for a paddle didn't need a *second* key name here, just a second
 * *instance*: `KeyInput.svelte` renders two touch zones in iambic mode and
 * attaches one `createPointerSource()` to each, translating each instance's
 * `'straight'` callback into `paddleDown('dit', …)`/`paddleDown('dah', …)`
 * itself. This module stays mode-agnostic on purpose.
 */

import type { KeyName, KeySource } from './keyboard';

/** Creates a {@link KeySource} driven by pointer events on a single surface. */
export function createPointerSource(): KeySource {
	let target: HTMLElement | undefined;
	let activePointerId: number | undefined;

	function onPointerDown(e: Event) {
		const ev = e as PointerEvent;
		// Only the primary button/contact keys; a second finger or a right-click
		// must not start a second, overlapping element.
		if (activePointerId !== undefined) return;
		ev.preventDefault();
		activePointerId = ev.pointerId;
		target?.setPointerCapture(ev.pointerId);
		source.onDown?.('straight', ev.timeStamp);
	}

	function release(timeMs: number) {
		if (activePointerId === undefined) return;
		activePointerId = undefined;
		source.onUp?.('straight', timeMs);
	}

	function onPointerUp(e: Event) {
		const ev = e as PointerEvent;
		if (ev.pointerId !== activePointerId) return;
		ev.preventDefault();
		release(ev.timeStamp);
	}

	// A cancelled pointer (browser gesture takeover, stylus lift, etc.) is
	// still a released key — the tone must not stay stuck on.
	function onPointerCancel(e: Event) {
		const ev = e as PointerEvent;
		if (ev.pointerId !== activePointerId) return;
		release(ev.timeStamp);
	}

	function onBlur(e: Event) {
		release(e.timeStamp);
	}

	const source: KeySource = {
		attach(t) {
			if (!(t instanceof HTMLElement)) {
				throw new TypeError('createPointerSource requires an HTMLElement target');
			}
			target = t;
			target.addEventListener('pointerdown', onPointerDown);
			target.addEventListener('pointerup', onPointerUp);
			target.addEventListener('pointercancel', onPointerCancel);
			window.addEventListener('blur', onBlur);
		},
		detach() {
			target?.removeEventListener('pointerdown', onPointerDown);
			target?.removeEventListener('pointerup', onPointerUp);
			target?.removeEventListener('pointercancel', onPointerCancel);
			window.removeEventListener('blur', onBlur);
			target = undefined;
			activePointerId = undefined;
		}
	};

	return source;
}

export type { KeyName, KeySource };
