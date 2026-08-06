<script lang="ts">
	/**
	 * Histogram of element durations (RF-5.3). A good fist shows two narrow
	 * columns well apart — one around the dit ideal, one around the dah ideal
	 * — so those two bins are highlighted rather than computed separately.
	 * Bar-height transitions are `motion-safe:` only (RNF-4.5).
	 */
	import type { KeyedElement } from '$lib/morse/keyer';
	import { durationsFor, type SpeedSettings } from '$lib/morse/timing';

	let { elements, speed, bins = 20 }: { elements: readonly KeyedElement[]; speed: SpeedSettings; bins?: number } =
		$props();

	const d = $derived(durationsFor(speed));
	const maxMs = $derived(Math.max(d.dahMs * 1.4, 1, ...elements.map((e) => e.durMs)));
	const binWidthMs = $derived(maxMs / bins);
	const counts = $derived.by(() => {
		const arr = new Array(bins).fill(0);
		for (const el of elements) {
			const idx = Math.min(bins - 1, Math.floor(el.durMs / binWidthMs));
			arr[idx]++;
		}
		return arr;
	});
	const maxCount = $derived(Math.max(1, ...counts));
	const ditBin = $derived(Math.min(bins - 1, Math.floor(d.ditMs / binWidthMs)));
	const dahBin = $derived(Math.min(bins - 1, Math.floor(d.dahMs / binWidthMs)));
</script>

<div
	class="flex h-32 items-end gap-0.5"
	role="img"
	aria-label="Histograma das durações de elemento: colunas estreitas e separadas indicam um punho consistente"
>
	{#each counts as count, i (i)}
		<div
			class="w-full rounded-t motion-safe:transition-[height] {i === ditBin || i === dahBin
				? 'bg-amber-400'
				: 'bg-slate-600'}"
			style="height: {count === 0 ? 1 : (count / maxCount) * 100}%"
			title="{count} elemento(s) perto de {Math.round(i * binWidthMs)}–{Math.round((i + 1) * binWidthMs)}ms"
		></div>
	{/each}
</div>
<div class="mt-1 flex justify-between text-xs text-slate-500">
	<span>0 ms</span>
	<span>{Math.round(maxMs)} ms</span>
</div>
