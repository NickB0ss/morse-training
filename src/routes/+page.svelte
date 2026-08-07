<script lang="ts">
	/** RF-1.x: Koch progress, streak, recommendation, and the last 5 sessions. */
	import { KOCH_ORDER } from '$lib/morse/alphabet';
	import {
		computeStreakDays,
		recommendNextMode,
		totalPracticeMs,
		type SessionResult
	} from '$lib/morse/session';
	import { progressStore } from '$lib/stores/progress.svelte';
	import { settings } from '$lib/stores/settings.svelte';

	const MODE_LABEL: Record<SessionResult['mode'], string> = {
		learn: 'Aprender',
		copy: 'Receber',
		send: 'Transmitir'
	};
	const MODE_HREF: Record<SessionResult['mode'], string> = {
		learn: '/learn',
		copy: '/copy',
		send: '/send'
	};

	const dominated = $derived(progressStore.dominatedChars);
	const remaining = $derived(KOCH_ORDER.length - progressStore.progress.unlockedCount);
	const streak = $derived(computeStreakDays(progressStore.sessions));
	const practicedMs = $derived(totalPracticeMs(progressStore.sessions));
	const recommendation = $derived(recommendNextMode(progressStore.progress, settings.speed));
	const lastSessions = $derived(
		[...progressStore.sessions].sort((a, b) => b.startedAt - a.startedAt).slice(0, 5)
	);

	function formatPracticedTime(ms: number): string {
		const totalMinutes = Math.round(ms / 60000);
		const h = Math.floor(totalMinutes / 60);
		const m = totalMinutes % 60;
		if (h === 0) return `${m} min`;
		return `${h}h${m.toString().padStart(2, '0')}`;
	}

	function formatDate(ms: number): string {
		return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
	}
</script>

<svelte:head><title>Morse Training</title></svelte:head>

<h1 class="text-3xl font-semibold text-slate-100">Seu progresso</h1>

{#if !progressStore.ready}
	<p class="mt-6 text-sm text-slate-500">Carregando…</p>
{:else}
	<div class="mt-6 grid gap-4 sm:grid-cols-3">
		<div class="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
			<p class="text-xs tracking-wider text-slate-500 uppercase">Método Koch</p>
			<p class="mt-2 text-2xl font-semibold text-slate-100">
				{dominated.length}<span class="text-slate-500">/{KOCH_ORDER.length}</span>
			</p>
			<p class="mt-1 text-sm text-slate-400">
				dominados · em treino: <span class="font-mono text-amber-300"
					>{progressStore.progress.currentChar}</span
				>
				· faltam {remaining}
			</p>
		</div>
		<div class="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
			<p class="text-xs tracking-wider text-slate-500 uppercase">Streak</p>
			<p class="mt-2 text-2xl font-semibold text-slate-100">
				{streak} <span class="text-base font-normal text-slate-500">dia{streak === 1 ? '' : 's'}</span>
			</p>
			<p class="mt-1 text-sm text-slate-400">dias seguidos com pelo menos uma sessão</p>
		</div>
		<div class="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
			<p class="text-xs tracking-wider text-slate-500 uppercase">Tempo praticado</p>
			<p class="mt-2 text-2xl font-semibold text-slate-100">{formatPracticedTime(practicedMs)}</p>
			<p class="mt-1 text-sm text-slate-400">no total, somando todas as sessões</p>
		</div>
	</div>

	<div class="mt-8 flex items-center gap-4">
		<a
			href={MODE_HREF[recommendation]}
			class="rounded-md bg-amber-400 px-4 py-2 font-medium text-slate-950 hover:bg-amber-300"
		>
			Continuar treino: {MODE_LABEL[recommendation]}
		</a>
	</div>

	<section class="mt-10 max-w-2xl">
		<h2 class="text-sm font-medium tracking-wider text-slate-400 uppercase">Últimas sessões</h2>
		{#if lastSessions.length === 0}
			<p class="mt-3 text-sm text-slate-500">Nenhuma sessão gravada ainda.</p>
		{:else}
			<ul class="mt-3 divide-y divide-slate-800 rounded-lg border border-slate-800">
				{#each lastSessions as session, i (i)}
					<li class="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
						<span class="text-slate-400">{formatDate(session.startedAt)}</span>
						<span class="text-slate-200">{MODE_LABEL[session.mode]}</span>
						<span class="font-mono text-slate-100">{Math.round(session.accuracy * 100)}%</span>
						<span class="font-mono text-slate-400">{session.effectiveWpm} WPM</span>
					</li>
				{/each}
			</ul>
			<a href="/stats" class="mt-3 inline-block text-sm text-amber-300 hover:underline">
				Ver todas as estatísticas →
			</a>
		{/if}
	</section>
{/if}
