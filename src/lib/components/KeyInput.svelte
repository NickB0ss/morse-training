<script lang="ts">
	/**
	 * Keying surface: straight key via the keyboard or via touch/mouse, with a
	 * tone indicator. Key handlers only ever call `Keyer`/`Sidetone` methods —
	 * never touch `$state` — because sidetone gating has to be immediate
	 * (ARCHITECTURE §3.2) and no framework render may be triggered by a key
	 * event (RNF-1.4). The one `$state` write per animation frame, in `frame()`,
	 * is the only place this component re-renders from.
	 */
	import { onDestroy, onMount, untrack } from 'svelte';
	import { Keyer, type KeyedElement, type KeyerSnapshot } from '$lib/morse/keyer';
	import type { SpeedSettings } from '$lib/morse/timing';
	import { resumeAudio } from '$lib/platform/audio/context';
	import { Sidetone } from '$lib/platform/audio/sidetone';
	import { createKeyboardSource, DEFAULT_KEY_BINDING } from '$lib/platform/input/keyboard';
	import { createPointerSource } from '$lib/platform/input/pointer';

	let {
		speed,
		frequencyHz,
		volume,
		onElement,
		onSnapshot
	}: {
		speed: SpeedSettings;
		frequencyHz: number;
		volume: number;
		/** Fires the instant an element completes — same data as `Keyer.onElement`. */
		onElement?: (el: KeyedElement) => void;
		/** Fires every animation frame with the live keyer state. */
		onSnapshot?: (snapshot: KeyerSnapshot, timeMs: number) => void;
	} = $props();

	// Read once for construction; later changes flow through the $effects below
	// instead, so the reactive `speed`/`frequencyHz`/`volume` props are never
	// implicitly captured by reference here.
	const keyer = new Keyer({ mode: 'straight', speed: untrack(() => speed) });
	const sidetone = new Sidetone({
		frequencyHz: untrack(() => frequencyHz),
		volume: untrack(() => volume)
	});
	const keyboardSource = createKeyboardSource(DEFAULT_KEY_BINDING);
	const pointerSource = createPointerSource();

	let audioStarted = false;
	let toneOn = $state(false);
	let surfaceEl: HTMLDivElement | undefined;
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
	pointerSource.onUp = (_key, timeMs) => {
		keyer.up(timeMs);
	};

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
		rafId = requestAnimationFrame(frame);
	});

	onDestroy(() => {
		if (!mounted) return;
		cancelAnimationFrame(rafId);
		keyboardSource.detach();
		pointerSource.detach();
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
</script>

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
		Segure <kbd class="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-slate-200"
			>espaço</kbd
		> ou toque aqui para chavear
	</p>
</div>
