<script lang="ts">
	/**
	 * Placeholder for a screen whose phase has not landed yet. It says what the
	 * screen will do and when, instead of showing an empty page.
	 */
	let {
		title,
		summary,
		phase,
		planned = []
	}: {
		title: string;
		summary: string;
		phase: string;
		planned?: readonly string[];
	} = $props();
</script>

<section class="max-w-2xl">
	<p class="font-mono text-xs tracking-widest text-amber-400/80 uppercase">{phase}</p>
	<h1 class="mt-2 text-3xl font-semibold text-slate-100">{title}</h1>
	<p class="mt-3 text-slate-400">{summary}</p>

	{#if planned.length > 0}
		<h2 class="mt-8 text-sm font-medium text-slate-300">O que esta tela vai ter</h2>
		<ul class="mt-3 space-y-2 text-sm text-slate-400">
			{#each planned as item (item)}
				<li class="flex gap-3">
					<span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-600" aria-hidden="true"
					></span>
					<span>{item}</span>
				</li>
			{/each}
		</ul>
	{/if}

	<p class="mt-8 text-sm text-slate-500">
		Enquanto isso, a <a href="/reference" class="text-amber-300 underline underline-offset-4"
			>referência</a
		> já está no ar.
	</p>
</section>
