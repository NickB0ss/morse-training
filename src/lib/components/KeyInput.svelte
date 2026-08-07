<script lang="ts">
	/**
	 * Keying surface: straight key or iambic paddle, via the keyboard or via
	 * touch/mouse, with a tone indicator. Key handlers only ever call
	 * `Keyer`/`Sidetone` methods — never touch `$state` — because sidetone
	 * gating has to be immediate (ARCHITECTURE §3.2) and no framework render
	 * may be triggered by a key event (RNF-1.4). The one `$state` write per
	 * animation frame, in `frame()`, is the only place this component
	 * re-renders from.
	 *
	 * `mode` is read once, at construction, like `speed` used to be before it
	 * gained a live `$effect` — but `Keyer` has no `setMode()` (MODULES.md
	 * never asked for one: straight and iambic decide duration from two
	 * fundamentally different sources, down/up vs. the keyer's own clock, so
	 * there is no sensible "convert this instance in place"). A parent that
	 * lets the user change keyer mode mid-session should wrap this component
	 * in `{#key mode}` to force a remount instead.
	 */
	import { onDestroy, onMount, untrack } from 'svelte';
	import { Keyer, type KeyedElement, type KeyerMode, type KeyerSnapshot } from '$lib/morse/keyer';
	import type { SpeedSettings } from '$lib/morse/timing';
	import { resumeAudio } from '$lib/platform/audio/context';
	import { Sidetone } from '$lib/platform/audio/sidetone';
	import { createKeyboardSource, DEFAULT_KEY_BINDING, type KeyBinding } from '$lib/platform/input/keyboard';
	import { createPointerSource } from '$lib/platform/input/pointer';

	let {
		mode = 'straight',
		keyBinding = DEFAULT_KEY_BINDING,
		speed,
		frequencyHz,
		volume,
		onElement,
		onSnapshot
	}: {
		mode?: KeyerMode;
		keyBinding?: KeyBinding;
		speed: SpeedSettings;
		frequencyHz: number;
		volume: number;
		/** Fires the instant an element completes — same data as `Keyer.onElement`. */
		onElement?: (el: KeyedElement) => void;
		/** Fires every animation frame with the live keyer state. */
		onSnapshot?: (snapshot: KeyerSnapshot, timeMs: number) => void;
	} = $props();

	const iambic = untrack(() => mode) !== 'straight';

	// Read once for construction; later changes flow through the $effects below
	// instead, so the reactive `speed`/`frequencyHz`/`volume` props are never
	// implicitly captured by reference here.
	const keyer = new Keyer({ mode: untrack(() => mode), speed: untrack(() => speed) });
	const sidetone = new Sidetone({
		frequencyHz: untrack(() => frequencyHz),
		volume: untrack(() => volume)
	});
	const keyboardSource = createKeyboardSource(untrack(() => keyBinding));
	const pointerSource = createPointerSource(); // straight, or the dit paddle in iambic mode
	const dahPointerSource = iambic ? createPointerSource() : undefined;

	let audioStarted = false;
	let toneOn = $state(false);
	let surfaceEl = $state<HTMLDivElement>();
	let dahSurfaceEl = $state<HTMLDivElement>();
	let rafId = 0;
	// `onMount` never runs during SSR, but Svelte still runs `onDestroy` right
	// after the server render — guards the cleanup below, which otherwise
	// calls browser-only APIs (`cancelAnimationFrame`, `window`) that don't
	// exist in that pass. Only matters for pages that render this component
	// unconditionally instead of behind user interaction.
	let mounted = false;

	keyer.onToneChange = (on) => sidetone.gate(on);
	keyer.onElement = (el) => onElement?.(el);

	function ensureAudio(): void {
		if (audioStarted) return;
		audioStarted = true;
		sidetone.start();
		void resumeAudio();
	}

	if (iambic) {
		keyboardSource.onDown = (key, timeMs) => {
			if (key !== 'dit' && key !== 'dah') return;
			ensureAudio();
			keyer.paddleDown(key, timeMs);
		};
		keyboardSource.onUp = (key, timeMs) => {
			if (key !== 'dit' && key !== 'dah') return;
			keyer.paddleUp(key, timeMs);
		};
		pointerSource.onDown = (_key, timeMs) => {
			ensureAudio();
			keyer.paddleDown('dit', timeMs);
		};
		pointerSource.onUp = (_key, timeMs) => keyer.paddleUp('dit', timeMs);
		if (dahPointerSource) {
			dahPointerSource.onDown = (_key, timeMs) => {
				ensureAudio();
				keyer.paddleDown('dah', timeMs);
			};
			dahPointerSource.onUp = (_key, timeMs) => keyer.paddleUp('dah', timeMs);
		}
	} else {
		keyboardSource.onDown = (key, timeMs) => {
			if (key !== 'straight') return;
			ensureAudio();
			keyer.down(timeMs);
		};
		keyboardSource.onUp = (key, timeMs) => {
			if (key !== 'straight') return;
			keyer.up(timeMs);
		};
		pointerSource.onDown = (_key, timeMs) => {
			ensureAudio();
			keyer.down(timeMs);
		};
		pointerSource.onUp = (_key, timeMs) => keyer.up(timeMs);
	}

	function frame(timeMs: number): void {
		keyer.tick(timeMs);
		const snap = keyer.snapshot();
		toneOn = snap.toneOn;
		onSnapshot?.(snap, timeMs);
		rafId = requestAnimationFrame(frame);
	}

	onMount(() => {
		mounted = true;
		keyboardSource.attach(window);
		if (surfaceEl) pointerSource.attach(surfaceEl);
		if (dahPointerSource && dahSurfaceEl) dahPointerSource.attach(dahSurfaceEl);
		rafId = requestAnimationFrame(frame);
	});

	onDestroy(() => {
		if (!mounted) return;
		cancelAnimationFrame(rafId);
		keyboardSource.detach();
		pointerSource.detach();
		dahPointerSource?.detach();
		sidetone.stop();
	});

	$effect(() => {
		keyer.setSpeed(speed);
	});
	$effect(() => {
		sidetone.setFrequency(frequencyHz);
	});
	$effect(() => {
		sidetone.setVolume(volume);
	});

	export function reset(): void {
		keyer.reset();
	}

	function codeLabel(code: string): string {
		return code.replace(/^Key/, '').replace(/^Digit/, '');
	}
</script>

{#if iambic}
	<div class="grid grid-cols-2 gap-3" aria-label="Superfície de chaveamento iâmbico">
		<div
			bind:this={surfaceEl}
			role="button"
			tabindex="0"
			aria-pressed={toneOn}
			aria-label="Pá de dit: pressione e segure"
			class="flex touch-none select-none flex-col items-center justify-center gap-2 rounded-lg border-2 py-8 text-center transition-colors {toneOn
				? 'border-amber-400 bg-amber-500/10'
				: 'border-slate-700 bg-slate-900/40'}"
		>
			<span class="h-10 w-10 rounded-full border-2 border-slate-600 bg-slate-800" aria-hidden="true"></span>
			<p class="text-sm text-slate-400">
				Dit —
				<kbd class="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-slate-200"
					>{codeLabel(keyBinding.ditPaddle)}</kbd
				>
			</p>
		</div>
		<div
			bind:this={dahSurfaceEl}
			role="button"
			tabindex="0"
			aria-pressed={toneOn}
			aria-label="Pá de dah: pressione e segure"
			class="flex touch-none select-none flex-col items-center justify-center gap-2 rounded-lg border-2 py-8 text-center transition-colors {toneOn
				? 'border-amber-400 bg-amber-500/10'
				: 'border-slate-700 bg-slate-900/40'}"
		>
			<span class="h-10 w-10 rounded-full border-2 border-slate-600 bg-slate-800" aria-hidden="true"></span>
			<p class="text-sm text-slate-400">
				Dah —
				<kbd class="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-slate-200"
					>{codeLabel(keyBinding.dahPaddle)}</kbd
				>
			</p>
		</div>
	</div>
{:else}
	<div
		bind:this={surfaceEl}
		role="button"
		tabindex="0"
		aria-pressed={toneOn}
		aria-label="Superfície de chaveamento: pressione e segure para enviar um tom"
		class="flex touch-none select-none flex-col items-center justify-center gap-3 rounded-lg border-2 py-10 text-center transition-colors {toneOn
			? 'border-amber-400 bg-amber-500/10'
			: 'border-slate-700 bg-slate-900/40'}"
	>
		<span
			class="h-16 w-16 rounded-full border-2 transition-colors {toneOn
				? 'border-amber-300 bg-amber-400 shadow-[0_0_24px_theme(colors.amber.400)]'
				: 'border-slate-600 bg-slate-800'}"
			aria-hidden="true"
		></span>
		<p class="text-sm text-slate-400">
			Segure
			<kbd class="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-slate-200"
				>{codeLabel(keyBinding.straight)}</kbd
			> ou toque aqui para chavear
		</p>
	</div>
{/if}
