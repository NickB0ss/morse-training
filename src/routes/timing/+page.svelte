<script lang="ts">
	/**
	 * Fist analyzer (ROADMAP fase 3, RF-5.x): free keying feeds `analyzeFist`
	 * straight from the elements `KeyInput`/`Keyer` already collect — no
	 * target text involved, this page is about the shape of the fist itself,
	 * not accuracy.
	 */
	import ElementHistogram from '$lib/components/ElementHistogram.svelte';
	import KeyInput from '$lib/components/KeyInput.svelte';
	import SpeedControl from '$lib/components/SpeedControl.svelte';
	import TimingChart from '$lib/components/TimingChart.svelte';
	import { analyzeFist, type ElementStats } from '$lib/morse/analysis';
	import type { KeyedElement } from '$lib/morse/keyer';
	import { settings } from '$lib/stores/settings.svelte';

	let elements = $state<KeyedElement[]>([]);
	let keyInput: { reset: () => void } | undefined;

	function onElement(el: KeyedElement): void {
		elements.push(el);
	}

	function clear(): void {
		elements = [];
		keyInput?.reset();
	}

	const analysis = $derived.by(() => (elements.length > 0 ? analyzeFist(elements, settings.speed) : null));

	function fmtMs(v: number): string {
		return `${Math.round(v)} ms`;
	}

	function fmtRatio(v: number): string {
		return `${v.toFixed(2)}×`;
	}

	const ROWS: { label: string; get: (a: NonNullable<typeof analysis>) => ElementStats }[] = [
		{ label: 'Dit', get: (a) => a.dit },
		{ label: 'Dah', get: (a) => a.dah },
		{ label: 'Gap intra-caractere', get: (a) => a.elementGap },
		{ label: 'Gap inter-caractere', get: (a) => a.charGap },
		{ label: 'Gap inter-palavra', get: (a) => a.wordGap }
	];
</script>

<svelte:head><title>Timing · Morse Training</title></svelte:head>

<h1 class="text-3xl font-semibold text-slate-100">Analisador de punho</h1>
<p class="mt-3 max-w-2xl text-slate-400">
	Chaveie livremente com a barra de espaço ou toque na superfície. A página mede o que você
	realmente enviou contra o ideal — regularidade é o que separa um punho legível de um ilegível, e
	regularidade se mede.
</p>

<div class="mt-6 max-w-xl rounded-lg border border-slate-800 bg-slate-900/40 p-4">
	<SpeedControl speed={settings.speed} onChange={(s) => settings.setSpeed(s)} />
</div>

<div class="mt-6 max-w-xl">
	<KeyInput
		bind:this={keyInput}
		speed={settings.speed}
		frequencyHz={settings.frequencyHz}
		volume={settings.volume}
		{onElement}
	/>
</div>

<div class="mt-4 flex items-center gap-4">
	<button
		type="button"
		onclick={clear}
		class="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-300 transition-colors hover:border-slate-500 hover:text-slate-100"
	>
		Limpar
	</button>
	<p class="text-sm text-slate-500">{elements.length} elemento(s) capturado(s)</p>
</div>

{#if !analysis}
	<p class="mt-8 max-w-xl text-slate-500">Chaveie ao menos um elemento para ver a análise.</p>
{:else}
	<div class="mt-10 grid gap-8 lg:grid-cols-2">
		<section>
			<h2 class="text-sm font-medium tracking-wide text-slate-300 uppercase">
				Sequência chaveada vs. ideal
			</h2>
			<div class="mt-3 rounded-lg border border-slate-800 bg-slate-900/40 p-3">
				<TimingChart {elements} speed={settings.speed} />
			</div>
		</section>

		<section>
			<h2 class="text-sm font-medium tracking-wide text-slate-300 uppercase">
				Histograma de durações
			</h2>
			<div class="mt-3 rounded-lg border border-slate-800 bg-slate-900/40 p-3">
				<ElementHistogram {elements} speed={settings.speed} />
			</div>
		</section>
	</div>

	<div class="mt-10 grid gap-8 lg:grid-cols-[auto_1fr]">
		<section class="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-slate-900/40 p-6">
			<p class="text-xs tracking-wide text-slate-500 uppercase">Consistência</p>
			<p class="mt-1 font-mono text-4xl font-semibold text-amber-300">
				{Math.round(analysis.consistencyScore)}
			</p>
			<p class="mt-1 text-xs text-slate-500">de 100</p>
			<div class="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-slate-400">
				<span>WPM estimado</span>
				<span class="text-right font-mono text-slate-200">{analysis.estimatedWpm.toFixed(1)}</span>
				<span>Razão dah:dit</span>
				<span class="text-right font-mono text-slate-200">{analysis.dahDitRatio.toFixed(2)}:1</span>
			</div>
		</section>

		<section class="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
			<table class="w-full text-sm">
				<thead>
					<tr class="text-left text-xs tracking-wide text-slate-500 uppercase">
						<th class="pb-2 font-medium">Métrica</th>
						<th class="pb-2 font-medium">Média</th>
						<th class="pb-2 font-medium">Desvio</th>
						<th class="pb-2 font-medium">n</th>
						<th class="pb-2 font-medium">vs. ideal</th>
					</tr>
				</thead>
				<tbody>
					{#each ROWS as row (row.label)}
						{@const stat = row.get(analysis)}
						<tr class="border-t border-slate-800">
							<td class="py-2 text-slate-300">{row.label}</td>
							<td class="py-2 font-mono text-slate-200">{stat.count > 0 ? fmtMs(stat.meanMs) : '—'}</td>
							<td class="py-2 font-mono text-slate-400">{stat.count > 0 ? `±${Math.round(stat.stdDevMs)} ms` : '—'}</td>
							<td class="py-2 font-mono text-slate-400">{stat.count}</td>
							<td class="py-2 font-mono {stat.count > 0 ? 'text-slate-200' : 'text-slate-600'}">
								{stat.count > 0 ? fmtRatio(stat.ratioToIdeal) : '—'}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</section>
	</div>

	<section class="mt-8 max-w-xl">
		<h2 class="text-sm font-medium tracking-wide text-slate-300 uppercase">Diagnóstico</h2>
		{#if analysis.diagnostics.length === 0}
			<p class="mt-3 text-slate-400">Nenhum defeito notado ainda — continue assim.</p>
		{:else}
			<ul class="mt-3 space-y-2">
				{#each analysis.diagnostics as diag (diag.metric + diag.message)}
					<li class="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-amber-200">
						{diag.message}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}
