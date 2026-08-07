<script lang="ts">
	/**
	 * RF-8.x: accuracy/WPM evolution, per-character accuracy, confusion
	 * matrix, session history. All derived from `progressStore` — no
	 * business logic here beyond shaping data for display.
	 */
	import type { SessionResult } from '$lib/morse/session';
	import { progressStore } from '$lib/stores/progress.svelte';

	type ModeFilter = 'all' | SessionResult['mode'];
	const MODE_LABEL: Record<SessionResult['mode'], string> = {
		learn: 'Aprender',
		copy: 'Receber',
		send: 'Transmitir'
	};

	let modeFilter = $state<ModeFilter>('all');

	const sortedSessions = $derived(
		[...progressStore.sessions].sort((a, b) => a.startedAt - b.startedAt)
	);
	const filteredSessions = $derived(
		modeFilter === 'all' ? sortedSessions : sortedSessions.filter((s) => s.mode === modeFilter)
	);

	const charAccuracy = $derived(
		Object.entries(progressStore.progress.perChar)
			.map(([char, stats]) => ({
				char,
				correct: stats.correct,
				wrong: stats.wrong,
				total: stats.correct + stats.wrong,
				accuracy: stats.correct + stats.wrong === 0 ? 1 : stats.correct / (stats.correct + stats.wrong)
			}))
			.filter((row) => row.total > 0)
			.sort((a, b) => a.accuracy - b.accuracy)
	);

	interface Confusion {
		expected: string;
		actual: string;
		count: number;
	}
	const confusions = $derived(
		Object.entries(progressStore.progress.perChar)
			.flatMap(([expected, stats]) =>
				Object.entries(stats.confusedWith).map(
					([actual, count]): Confusion => ({ expected, actual, count })
				)
			)
			.sort((a, b) => b.count - a.count)
	);

	function points(values: number[], height: number): string {
		if (values.length === 0) return '';
		const max = Math.max(...values, 1e-6);
		const min = Math.min(...values, 0);
		const range = max - min || 1;
		const stepX = values.length > 1 ? 100 / (values.length - 1) : 0;
		return values
			.map((v, i) => `${(i * stepX).toFixed(2)},${(height - ((v - min) / range) * height).toFixed(2)}`)
			.join(' ');
	}

	const accuracySeries = $derived(sortedSessions.map((s) => Math.round(s.accuracy * 100)));
	const wpmSeries = $derived(sortedSessions.map((s) => s.effectiveWpm));

	function formatDate(ms: number): string {
		return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
	}

	function formatDuration(ms: number): string {
		const totalSeconds = Math.round(ms / 1000);
		const m = Math.floor(totalSeconds / 60);
		const s = totalSeconds % 60;
		return `${m}:${s.toString().padStart(2, '0')}`;
	}
</script>

<svelte:head><title>Estatísticas · Morse Training</title></svelte:head>

<h1 class="text-3xl font-semibold text-slate-100">Estatísticas</h1>
<p class="mt-3 max-w-2xl text-slate-400">
	Precisão e velocidade ao longo do tempo, e quais pares de caracteres você troca.
</p>

{#if sortedSessions.length === 0}
	<p class="mt-8 max-w-xl text-slate-500">
		Nenhuma sessão gravada ainda. Pratique em <a href="/learn" class="text-amber-300 hover:underline"
			>Aprender</a
		>,
		<a href="/copy" class="text-amber-300 hover:underline">Receber</a>
		ou
		<a href="/send" class="text-amber-300 hover:underline">Transmitir</a> para ver estatísticas aqui.
	</p>
{:else}
	<section class="mt-8 max-w-3xl">
		<h2 class="text-sm font-medium tracking-wider text-slate-300 uppercase">Evolução</h2>
		<div class="mt-3 grid gap-4 sm:grid-cols-2">
			<div class="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
				<p class="text-xs text-slate-500">Precisão por sessão (%)</p>
				<svg viewBox="0 0 100 40" class="mt-2 h-20 w-full" preserveAspectRatio="none">
					<polyline
						points={points(accuracySeries, 40)}
						fill="none"
						stroke="#34d399"
						stroke-width="1.5"
						vector-effect="non-scaling-stroke"
					/>
				</svg>
				<p class="mt-1 text-right font-mono text-sm text-emerald-300">
					{accuracySeries.at(-1)}%
				</p>
			</div>
			<div class="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
				<p class="text-xs text-slate-500">WPM efetivo por sessão</p>
				<svg viewBox="0 0 100 40" class="mt-2 h-20 w-full" preserveAspectRatio="none">
					<polyline
						points={points(wpmSeries, 40)}
						fill="none"
						stroke="#fbbf24"
						stroke-width="1.5"
						vector-effect="non-scaling-stroke"
					/>
				</svg>
				<p class="mt-1 text-right font-mono text-sm text-amber-300">{wpmSeries.at(-1)}</p>
			</div>
		</div>
	</section>

	<section class="mt-10 max-w-3xl">
		<h2 class="text-sm font-medium tracking-wider text-slate-300 uppercase">
			Precisão por caractere
		</h2>
		{#if charAccuracy.length === 0}
			<p class="mt-2 text-sm text-slate-500">Sem respostas registradas ainda.</p>
		{:else}
			<div class="mt-3 overflow-x-auto rounded-lg border border-slate-800">
				<table class="w-full text-left text-sm">
					<thead class="bg-slate-900/60 text-slate-400">
						<tr>
							<th class="px-3 py-2 font-medium">Caractere</th>
							<th class="px-3 py-2 font-medium">Precisão</th>
							<th class="px-3 py-2 font-medium">Amostras</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-800">
						{#each charAccuracy as row (row.char)}
							<tr>
								<td class="px-3 py-2 font-mono text-slate-100">{row.char}</td>
								<td class="px-3 py-2 font-mono {row.accuracy < 0.9 ? 'text-red-300' : 'text-emerald-300'}">
									{Math.round(row.accuracy * 100)}%
								</td>
								<td class="px-3 py-2 text-slate-400">{row.total}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>

	<section class="mt-10 max-w-3xl">
		<h2 class="text-sm font-medium tracking-wider text-slate-300 uppercase">Matriz de confusão</h2>
		{#if confusions.length === 0}
			<p class="mt-2 text-sm text-slate-500">Nenhuma troca registrada ainda.</p>
		{:else}
			<div class="mt-3 overflow-x-auto rounded-lg border border-slate-800">
				<table class="w-full text-left text-sm">
					<thead class="bg-slate-900/60 text-slate-400">
						<tr>
							<th class="px-3 py-2 font-medium">Esperado</th>
							<th class="px-3 py-2 font-medium">Digitado</th>
							<th class="px-3 py-2 font-medium">Vezes</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-800">
						{#each confusions as c, i (i)}
							<tr>
								<td class="px-3 py-2 font-mono text-slate-100">{c.expected}</td>
								<td class="px-3 py-2 font-mono text-red-300">{c.actual}</td>
								<td class="px-3 py-2 text-slate-400">{c.count}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>

	<section class="mt-10 max-w-3xl">
		<div class="flex items-center justify-between">
			<h2 class="text-sm font-medium tracking-wider text-slate-300 uppercase">
				Histórico de sessões
			</h2>
			<select
				bind:value={modeFilter}
				class="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-slate-200"
			>
				<option value="all">Todos os modos</option>
				<option value="learn">Aprender</option>
				<option value="copy">Receber</option>
				<option value="send">Transmitir</option>
			</select>
		</div>
		<div class="mt-3 overflow-x-auto rounded-lg border border-slate-800">
			<table class="w-full text-left text-sm">
				<thead class="bg-slate-900/60 text-slate-400">
					<tr>
						<th class="px-3 py-2 font-medium">Data</th>
						<th class="px-3 py-2 font-medium">Modo</th>
						<th class="px-3 py-2 font-medium">Precisão</th>
						<th class="px-3 py-2 font-medium">WPM</th>
						<th class="px-3 py-2 font-medium">Duração</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-800">
					{#each [...filteredSessions].reverse() as session, i (i)}
						<tr>
							<td class="px-3 py-2 text-slate-400">{formatDate(session.startedAt)}</td>
							<td class="px-3 py-2 text-slate-200">{MODE_LABEL[session.mode]}</td>
							<td class="px-3 py-2 font-mono text-slate-100">
								{Math.round(session.accuracy * 100)}%
							</td>
							<td class="px-3 py-2 font-mono text-slate-400">
								{session.effectiveWpm}/{session.charWpm}
							</td>
							<td class="px-3 py-2 text-slate-400">{formatDuration(session.durationMs)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{/if}
