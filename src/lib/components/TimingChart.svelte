<script lang="ts">
	/**
	 * Bars of the keyed sequence on a real time scale, ideal duration outlined
	 * behind each one (RF-5.1). Canvas redrawn from a `$effect` scheduling a
	 * single `requestAnimationFrame` per data change — not a running animation
	 * loop, so there is nothing to gate behind `prefers-reduced-motion`
	 * (RNF-4.5): the canvas only ever repaints once per update, never scrolls
	 * or transitions on its own.
	 */
	import { onMount } from 'svelte';
	import type { KeyedElement } from '$lib/morse/keyer';
	import { durationsFor, type SpeedSettings } from '$lib/morse/timing';

	let {
		elements,
		speed,
		maxElements = 24
	}: { elements: readonly KeyedElement[]; speed: SpeedSettings; maxElements?: number } = $props();

	let canvasEl: HTMLCanvasElement | undefined;
	let containerEl: HTMLDivElement | undefined;
	let rafId = 0;

	const HEIGHT = 160;
	const PAD = 12;
	const BAR_H = 40;
	const ACTUAL_Y = 28;
	const IDEAL_Y = 92;

	function scheduleDraw(): void {
		cancelAnimationFrame(rafId);
		rafId = requestAnimationFrame(draw);
	}

	function draw(): void {
		if (!canvasEl || !containerEl) return;
		const dpr = window.devicePixelRatio || 1;
		const width = containerEl.clientWidth || 1;

		canvasEl.width = width * dpr;
		canvasEl.height = HEIGHT * dpr;
		canvasEl.style.width = `${width}px`;
		canvasEl.style.height = `${HEIGHT}px`;

		const ctx = canvasEl.getContext('2d');
		if (!ctx) return;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, width, HEIGHT);

		ctx.fillStyle = '#94a3b8';
		ctx.font = '11px system-ui, sans-serif';
		ctx.fillText('chaveado', PAD, ACTUAL_Y - 8);
		ctx.fillText('ideal', PAD, IDEAL_Y - 8);

		const shown = elements.slice(-maxElements);
		if (shown.length === 0) {
			ctx.fillStyle = '#64748b';
			ctx.font = '13px system-ui, sans-serif';
			ctx.fillText('Chaveie para ver o gráfico.', PAD, HEIGHT / 2);
			return;
		}

		const d = durationsFor(speed);
		const totalMs = shown.reduce((sum, el) => sum + Math.max(el.gapBeforeMs, 0) + el.durMs, 0) || 1;
		const pxPerMs = (width - 2 * PAD) / totalMs;

		let x = PAD;
		for (const el of shown) {
			x += Math.max(el.gapBeforeMs, 0) * pxPerMs;

			const idealMs = el.element === 'dit' ? d.ditMs : d.dahMs;
			const idealW = Math.max(idealMs * pxPerMs, 1);
			ctx.strokeStyle = '#475569';
			ctx.lineWidth = 1;
			ctx.strokeRect(x + 0.5, IDEAL_Y + 0.5, idealW, BAR_H);

			const actualW = Math.max(el.durMs * pxPerMs, 1);
			ctx.fillStyle = el.element === 'dit' ? '#fbbf24' : '#f59e0b';
			ctx.fillRect(x, ACTUAL_Y, actualW, BAR_H);

			x += actualW;
		}
	}

	$effect(() => {
		// `elements` is a `$state` array mutated in place (`.push` per keyed
		// element, ARCHITECTURE camada 2/3 boundary): reading the bare
		// identifier only tracks reassignment, not in-place mutation. Reading
		// `.length` is what actually subscribes this effect to each push.
		elements.length;
		speed;
		scheduleDraw();
	});

	onMount(() => {
		const ro = new ResizeObserver(scheduleDraw);
		if (containerEl) ro.observe(containerEl);
		return () => {
			ro.disconnect();
			cancelAnimationFrame(rafId);
		};
	});
</script>

<div
	bind:this={containerEl}
	class="w-full"
	role="img"
	aria-label="Barras do que foi chaveado comparado ao ideal, em escala de tempo real"
>
	<canvas bind:this={canvasEl} height={HEIGHT} class="w-full" aria-hidden="true"></canvas>
</div>
