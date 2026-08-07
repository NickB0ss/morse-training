<script lang="ts">
	/**
	 * Reception drill (RF-3.1, 3.2). Content sources all draw from the Koch
	 * dominated set (`progressStore.activeChars`), not a manual letters/
	 * digits/all toggle — RF-3.1 says "do conjunto dominado" specifically,
	 * and now that `progressStore` exists (fase 4) there is no reason for
	 * `/copy` to offer a charset independent of what `/learn` has actually
	 * unlocked. Word-shaped sources (`commonWords`/`callsigns`/`qsoScript`)
	 * legitimately come back `''` for an early learner — see `content.ts` —
	 * and the UI says so rather than silently doing nothing.
	 *
	 * Block mode (fase 1) and live mode (RF-3.2, fase 5) share one state
	 * machine: `phase` covers idle/active/result, and a separate `isPlaying`
	 * flag decides whether the input is visible yet. Block mode gates the
	 * input behind playback finishing; live mode shows it immediately and
	 * lets the user type while the audio keeps going, uninterrupted.
	 */
	import DiffView from '$lib/components/DiffView.svelte';
	import SpeedControl from '$lib/components/SpeedControl.svelte';
	import { callsigns, commonWords, qsoScript, randomChars, randomGroups } from '$lib/morse/content';
	import { encodeText } from '$lib/morse/encode';
	import { alignAttempts, scoreSession, type SessionResult } from '$lib/morse/session';
	import { resumeAudio } from '$lib/platform/audio/context';
	import { TimelinePlayer } from '$lib/platform/audio/player';
	import { progressStore } from '$lib/stores/progress.svelte';
	import { settings } from '$lib/stores/settings.svelte';

	const SOURCE_OPTIONS = [
		{ id: 'chars', label: 'Caracteres aleatórios' },
		{ id: 'groups', label: 'Grupos de 5' },
		{ id: 'words', label: 'Palavras comuns' },
		{ id: 'callsigns', label: 'Indicativos (callsigns)' },
		{ id: 'qso', label: 'QSO simulado' }
	] as const;
	type Source = (typeof SOURCE_OPTIONS)[number]['id'];

	const INPUT_MODE_OPTIONS = [
		{ id: 'blocks', label: 'Por blocos — ouve, digita, confere' },
		{ id: 'live', label: 'Ao vivo — digita enquanto ouve' }
	] as const;
	type InputMode = (typeof INPUT_MODE_OPTIONS)[number]['id'];

	const GROUP_COUNTS = [3, 5, 10] as const;

	type Phase = 'idle' | 'active' | 'result';

	const player = new TimelinePlayer();

	let source = $state<Source>('groups');
	let inputMode = $state<InputMode>('blocks');
	let groupCount = $state<(typeof GROUP_COUNTS)[number]>(5);
	let phase = $state<Phase>('idle');
	let isPlaying = $state(false);
	let target = $state('');
	let typed = $state('');
	let result = $state<SessionResult | null>(null);
	let startedAt = 0;
	let answerEl = $state<HTMLInputElement>();

	function generateTarget(): string {
		const charset = progressStore.activeChars;
		const count = groupCount * 5;
		switch (source) {
			case 'chars':
				return randomChars({ charset, count });
			case 'groups':
				return randomGroups({ charset, count, groupSize: 5 });
			case 'words':
				return commonWords({ charset, count });
			case 'callsigns':
				return callsigns({ charset, count });
			case 'qso':
				return qsoScript({ charset });
		}
	}

	async function playTimeline() {
		isPlaying = true;
		await resumeAudio();
		await player.play(encodeText(target, settings.speed), {
			frequencyHz: settings.frequencyHz,
			volume: settings.volume
		});
		isPlaying = false;
		if (inputMode === 'live') answerEl?.focus();
	}

	function start() {
		target = generateTarget();
		typed = '';
		result = null;
		phase = 'active';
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

	const showInput = $derived(phase === 'active' && (inputMode === 'live' || !isPlaying));
</script>

<svelte:head><title>Receber · Morse Training</title></svelte:head>

<h1 class="text-3xl font-semibold text-slate-100">Receber</h1>
<p class="mt-3 max-w-2xl text-slate-400">
	Ouça e escreva o que entendeu. A correção alinha caractere a caractere, então uma letra perdida
	não desalinha o resto.
</p>

<div class="mt-8 grid max-w-xl gap-6 sm:grid-cols-2">
	<div>
		<label for="source" class="block text-sm font-medium text-slate-300">Fonte</label>
		<select
			id="source"
			bind:value={source}
			disabled={phase === 'active'}
			class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
		>
			{#each SOURCE_OPTIONS as opt (opt.id)}
				<option value={opt.id}>{opt.label}</option>
			{/each}
		</select>
	</div>
	<div>
		<label for="input-mode" class="block text-sm font-medium text-slate-300">Modo</label>
		<select
			id="input-mode"
			bind:value={inputMode}
			disabled={phase === 'active'}
			class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
		>
			{#each INPUT_MODE_OPTIONS as opt (opt.id)}
				<option value={opt.id}>{opt.label}</option>
			{/each}
		</select>
	</div>
	{#if source === 'chars' || source === 'groups' || source === 'words' || source === 'callsigns'}
		<div>
			<label for="group-count" class="block text-sm font-medium text-slate-300">
				Tamanho da rodada
			</label>
			<select
				id="group-count"
				bind:value={groupCount}
				disabled={phase === 'active'}
				class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
			>
				{#each GROUP_COUNTS as n (n)}
					<option value={n}>{n} grupos de 5</option>
				{/each}
			</select>
		</div>
	{/if}
</div>

<p class="mt-3 max-w-xl text-xs text-slate-500">
	Conjunto ativo: <span class="font-mono text-slate-400">{progressStore.activeChars.join(' ')}</span>
</p>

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
	{:else if phase === 'active'}
		{#if isPlaying}
			<p class="font-mono text-sm text-amber-300" role="status">Tocando…</p>
		{/if}

		{#if !showInput}
			<button
				type="button"
				onclick={() => player.stop()}
				class="mt-3 rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"
			>
				Parar
			</button>
		{:else if target === ''}
			<p class="text-sm text-red-300">
				Nenhum conteúdo coube no conjunto ativo — desbloqueie mais caracteres em
				<a href="/learn" class="underline">Aprender</a> ou escolha outra fonte.
			</p>
		{:else}
			<label for="copy-answer" class="block text-sm font-medium text-slate-300">
				O que você ouviu?
			</label>
			<input
				bind:this={answerEl}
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
				{#if inputMode === 'blocks'}
					<button
						type="button"
						onclick={playTimeline}
						class="rounded-md border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800"
					>
						Repetir
					</button>
				{/if}
			</div>
		{/if}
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
