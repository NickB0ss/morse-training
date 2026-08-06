<script lang="ts">
	/**
	 * A pattern drawn to scale: a dah is three times a dit, gaps are one dit.
	 * Purely decorative — the text pattern next to it carries the information,
	 * so the shape is hidden from screen readers.
	 */
	let { pattern, size = 'md' }: { pattern: string; size?: 'sm' | 'md' } = $props();

	const unit = $derived(size === 'sm' ? 4 : 6);
	const height = $derived(size === 'sm' ? 'h-1.5' : 'h-2');
</script>

<span class="inline-flex items-center" style="gap: {unit}px" aria-hidden="true">
	{#each pattern as element, i (i)}
		<span
			class="{height} rounded-full bg-amber-400/80"
			style="width: {element === '.' ? unit : unit * 3}px"
		></span>
	{/each}
</span>
