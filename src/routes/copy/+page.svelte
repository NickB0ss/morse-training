<script lang="ts">
	/**
	 * Block mode (RF-3.2, part 1 of 2): hear a batch of groups, type what you
	 * heard, check it. Live mode — typing while it plays, no pause — is fase 5.
	 */
	import DiffView from '$lib/components/DiffView.svelte';
	import SpeedControl from '$lib/components/SpeedControl.svelte';
	import { CHARACTERS } from '$lib/morse/alphabet';
	import { randomGroups } from '$lib/morse/content';
	import { encodeText } from '$lib/morse/encode';
	import { alignAttempts, scoreSession, type SessionResult } from '$lib/morse/session';
	import { resumeAudio } from '$lib/platform/audio/context';
	import { TimelinePlayer } from '$lib/platform/audio/player';
	import { progressStore } from '$lib/stores/progress.svelte';
	import { settings } from '$lib/stores/settings.svelte';

	const LETTERS = CHARACTERS.filter((c) => c.kind === 'letter').map((c) => c.char);
	const DIGITS = CHARACTERS.filter((c) => c.kind === 'digit').map((c) => c.char);

	const CHARSET_OPTIONS = [
		{ id: 'letters', label: 'Letras', chars: LETTERS },
		{ id: 'digits', label: 'Números', chars: DIGITS },
		{ id: 'all', label: 'Letras e números', chars: [...LETTERS, ...DIGITS] }
	] as const;

	const GROUP_COUNTS = [3, 5, 10] as const;

	type Phase = 'idle' | 'playing' | 'answering' | 'result';

	const player = new TimelinePlayer();

	let charsetId = $state<(typeof CHARSET_OPTIONS)[number]['id']>('letters');
	let groupCount = $state<(typeof GROUP_COUNTS)[number]>(5);
	let phase = $state<Phase>('idle');
	let target = $state('');
	let typed = $state('');
	let result = $state<SessionResult | null>(null);
	let startedAt = 0;

	const charset = $derived(CHARSET_OPTIONS.find((o) => o.id === charsetId)!.chars);

	async function playTimeline() {
		phase = 'playing';
		await resumeAudio();
		await player.play(encodeText(target, settings.speed), {
			frequencyHz: settings.frequencyHz,
			volume: settings.volume
		});
		phase = 'answering';
	}

	function start() {
		target = randomGroups({ charset, count: groupCount * 5, groupSize: 5 });
		typed = '';
		result = null;
		startedAt = Date.now();
		void playTimeline();
	}

	function submit() {
		const sent = target.replace(/ /g, '');
		const answer = typed.toUpperCase().replace(/\s+/g, '');
		const attempts = alignAttempts(sent, answer);
		result = scoreSession(attempts, {
			mode: 'copy',
			startedAt,
			durationMs: Date.now() - startedAt,
			speed: settings.speed
		});
		phase = 'result';

		// RF-3.5: per-character confusion matrix, same accounting /learn uses.
		// Insertions (`expected === ''`) have nothing to attribute the miss to.
		for (const attempt of attempts) {
			if (attempt.expected === '') continue;
			progressStore.recordAttempt(attempt.expected, attempt.actual);
		}
		void progressStore.addSession(result);
	}

	function onAnswerKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') submit();
	}
</script>

<svelte:head><title>Receber · Morse Training</title></svelte:head>

<h1 class="text-3xl font-semibold text-slate-100">Receber</h1>
<p class="mt-3 max-w-2xl text-slate-400">
	Ouça os grupos e escreva o que entendeu. A correção alinha caractere a caractere, então uma
	letra perdida não desalinha o resto.
</p>

<div class="mt-8 grid max-w-xl gap-6 sm:grid-cols-2">
	<div>
		<label for="charset" class="block text-sm font-medium text-slate-300">Conjunto</label>
		<select
			id="charset"
			bind:value={charsetId}
			disabled={phase === 'playing'}
			class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
		>
			{#each CHARSET_OPTIONS as opt (opt.id)}
				<option value={opt.id}>{opt.label}</option>
			{/each}
		</select>
	</div>
	<div>
		<label for="group-count" class="block text-sm font-medium text-slate-300">
			Grupos de 5 por rodada
		</label>
		<select
			id="group-count"
			bind:value={groupCount}
			disabled={phase === 'playing'}
			class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
		>
			{#each GROUP_COUNTS as n (n)}
				<option value={n}>{n}</option>
			{/each}
		</select>
	</div>
</div>

<div class="mt-6 max-w-xl rounded-lg border border-slate-800 bg-slate-900/40 p-4">
	<SpeedControl speed={settings.speed} onChange={(s) => settings.setSpeed(s)} />
</div>

<div class="mt-8 max-w-xl">
	{#if phase === 'idle'}
		<button
			type="button"
			onclick={start}
			class="rounded-md bg-amber-500 px-4 py-2 font-medium text-slate-950 transition-colors hover:bg-amber-400"
		>
			Começar
		</button>
	{:else if phase === 'playing'}
		<p class="font-mono text-sm text-amber-300" role="status">Tocando…</p>
		<button
			type="button"
			onclick={() => player.stop()}
			class="mt-3 rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"
		>
			Parar
		</button>
	{:else if phase === 'answering'}
		<label for="copy-answer" class="block text-sm font-medium text-slate-300">
			O que você ouviu?
		</label>
		<input
			id="copy-answer"
			type="text"
			bind:value={typed}
			onkeydown={onAnswerKeydown}
			autocomplete="off"
			spellcheck="false"
			autocapitalize="characters"
			placeholder="KMRSU UOIAP"
			class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 font-mono uppercase text-slate-100 placeholder:text-slate-600 placeholder:normal-case"
		/>
		<div class="mt-3 flex gap-2">
			<button
				type="button"
				onclick={submit}
				class="rounded-md bg-amber-500 px-4 py-2 font-medium text-slate-950 transition-colors hover:bg-amber-400"
			>
				Conferir
			</button>
			<button
				type="button"
				onclick={playTimeline}
				class="rounded-md border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800"
			>
				Repetir
			</button>
		</div>
	{:else if phase === 'result' && result}
		<p class="text-lg text-slate-100">
			Precisão: <span class="font-mono font-semibold text-amber-300"
				>{Math.round(result.accuracy * 100)}%</span
			>
		</p>
		<div class="mt-4">
			<DiffView attempts={result.attempts} />
		</div>
		<button
			type="button"
			onclick={start}
			class="mt-6 rounded-md bg-amber-500 px-4 py-2 font-medium text-slate-950 transition-colors hover:bg-amber-400"
		>
			Próxima rodada
		</button>
	{/if}
</div>
