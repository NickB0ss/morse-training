<script lang="ts">
	/**
	 * Koch method drill (RF-2.1 to 2.6). Sound only: no morse table, no
	 * pattern hint, no visible text field. The keyboard itself is the answer
	 * (RF-2.2, 2.4) — this component reads raw `keydown`, not an `<input>`.
	 */
	import { encodeText } from '$lib/morse/encode';
	import { scoreSession, type Attempt } from '$lib/morse/session';
	import { resumeAudio } from '$lib/platform/audio/context';
	import { TimelinePlayer } from '$lib/platform/audio/player';
	import { settings } from '$lib/stores/settings.svelte';
	import { progressStore } from '$lib/stores/progress.svelte';

	const SESSION_MS = 5 * 60 * 1000;

	type Phase = 'idle' | 'playing' | 'waiting' | 'wrong' | 'done';

	const player = new TimelinePlayer();

	let phase = $state<Phase>('idle');
	let target = $state('');
	let lastWrong = $state<{ expected: string; actual: string } | null>(null);
	let attempts = $state<Attempt[]>([]);
	let correctStreak = $state(0);
	let offerUnlock = $state(false);
	let remainingMs = $state(SESSION_MS);
	let startedAt = 0;
	let waitStartedAt = 0;
	let timerHandle: ReturnType<typeof setInterval> | undefined;

	function stopTimer(): void {
		clearInterval(timerHandle);
		timerHandle = undefined;
	}

	async function playTarget(char: string): Promise<void> {
		phase = 'playing';
		target = char;
		await resumeAudio();
		await player.play(encodeText(char, settings.speed), {
			frequencyHz: settings.frequencyHz,
			volume: settings.volume
		});
		waitStartedAt = performance.now();
		phase = 'waiting';
	}

	function nextChar(afterWrong?: string): void {
		// RF-2.3: a wrong answer re-enqueues the same character for an
		// immediate retry rather than letting the weighted draw postpone it.
		const char = afterWrong ?? progressStore.nextDrillChar();
		void playTarget(char);
	}

	function start(): void {
		attempts = [];
		correctStreak = 0;
		offerUnlock = false;
		lastWrong = null;
		remainingMs = SESSION_MS;
		startedAt = Date.now();
		timerHandle = setInterval(() => {
			remainingMs = Math.max(0, SESSION_MS - (Date.now() - startedAt));
			if (remainingMs === 0) finish();
		}, 250);
		nextChar();
	}

	function finish(): void {
		stopTimer();
		phase = 'done';
		if (attempts.length > 0) {
			const result = scoreSession(attempts, {
				mode: 'learn',
				startedAt,
				durationMs: Date.now() - startedAt,
				speed: settings.speed
			});
			void progressStore.addSession(result);
		}
	}

	function handleAnswer(actual: string): void {
		if (phase !== 'waiting') return;
		const expected = target;
		const correct = actual === expected;
		const responseMs = performance.now() - waitStartedAt;
		attempts = [
			...attempts,
			{ expected, actual, correct, responseMs, atMs: Date.now() - startedAt }
		];

		const unlockEligible = progressStore.recordAttempt(expected, actual);

		if (correct) {
			correctStreak += 1;
			lastWrong = null;
			if (unlockEligible && expected === progressStore.progress.currentChar) {
				offerUnlock = true;
				phase = 'wrong'; // reuse the paused state to show the unlock offer
				return;
			}
			nextChar();
		} else {
			correctStreak = 0;
			lastWrong = { expected, actual: actual || '(sem resposta)' };
			phase = 'wrong';
		}
	}

	function retryAfterWrong(): void {
		const char = target;
		lastWrong = null;
		nextChar(char);
	}

	function continueAfterUnlockPrompt(): void {
		offerUnlock = false;
		nextChar();
	}

	function unlock(): void {
		progressStore.unlockNext();
		offerUnlock = false;
		nextChar();
	}

	function onKeydown(e: KeyboardEvent): void {
		if (phase === 'wrong') {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				if (offerUnlock) continueAfterUnlockPrompt();
				else retryAfterWrong();
			}
			return;
		}
		if (phase !== 'waiting') return;
		if (e.key.length !== 1) return;
		e.preventDefault();
		handleAnswer(e.key.toUpperCase());
	}

	function formatTime(ms: number): string {
		const totalSeconds = Math.ceil(ms / 1000);
		const m = Math.floor(totalSeconds / 60);
		const s = totalSeconds % 60;
		return `${m}:${s.toString().padStart(2, '0')}`;
	}
</script>

<svelte:window onkeydown={onKeydown} />

<svelte:head><title>Aprender · Morse Training</title></svelte:head>

<h1 class="text-3xl font-semibold text-slate-100">Aprender</h1>
<p class="mt-3 max-w-2xl text-slate-400">
	Método Koch: ouça o caractere e digite a letra correspondente. Sem tabela, sem dica visual — só o
	som.
</p>

<div class="mt-6 max-w-xl rounded-lg border border-slate-800 bg-slate-900/40 p-4 text-sm text-slate-400">
	<p>
		Conjunto ativo: <span class="font-mono text-slate-200">{progressStore.activeChars.join(' ')}</span>
	</p>
	<p class="mt-1">
		Caractere em treino: <span class="font-mono font-semibold text-amber-300"
			>{progressStore.progress.currentChar}</span
		>
	</p>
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
	{:else if phase === 'done'}
		<p class="text-lg text-slate-100">
			Sessão encerrada. {attempts.filter((a) => a.correct).length} de {attempts.length} corretos.
		</p>
		<button
			type="button"
			onclick={start}
			class="mt-6 rounded-md bg-amber-500 px-4 py-2 font-medium text-slate-950 transition-colors hover:bg-amber-400"
		>
			Nova sessão
		</button>
	{:else}
		<div class="flex items-center justify-between">
			<p class="font-mono text-sm text-slate-500" aria-hidden="true">Sequência: {correctStreak}</p>
			<p class="font-mono text-sm text-slate-500" role="timer">{formatTime(remainingMs)}</p>
		</div>

		<div class="mt-4 rounded-lg border border-slate-800 bg-slate-900/40 p-8 text-center">
			{#if phase === 'playing'}
				<p class="text-lg text-amber-300" role="status">Tocando…</p>
			{:else if phase === 'waiting'}
				<p class="text-lg text-slate-300" role="status">Digite a letra que ouviu</p>
			{:else if phase === 'wrong' && offerUnlock}
				<p class="text-lg text-emerald-300" role="status">
					90% em {progressStore.progress.recentCurrent.length} respostas com
					{progressStore.progress.currentChar} — desbloquear o próximo caractere?
				</p>
				<div class="mt-4 flex justify-center gap-2">
					<button
						type="button"
						onclick={unlock}
						class="rounded-md bg-emerald-500 px-4 py-2 font-medium text-slate-950 hover:bg-emerald-400"
					>
						Desbloquear
					</button>
					<button
						type="button"
						onclick={continueAfterUnlockPrompt}
						class="rounded-md border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
					>
						Continuar sem desbloquear
					</button>
				</div>
			{:else if phase === 'wrong' && lastWrong}
				<p class="text-lg text-red-300" role="status">
					Era <span class="font-mono font-semibold">{lastWrong.expected}</span>
					{#if lastWrong.actual !== '(sem resposta)'}
						— você digitou <span class="font-mono">{lastWrong.actual}</span>
					{/if}
				</p>
				<div class="mt-4 flex justify-center gap-2">
					<button
						type="button"
						onclick={() => player.play(encodeText(target, settings.speed), { frequencyHz: settings.frequencyHz, volume: settings.volume })}
						class="rounded-md border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
					>
						Repetir som
					</button>
					<button
						type="button"
						onclick={retryAfterWrong}
						class="rounded-md bg-amber-500 px-4 py-2 font-medium text-slate-950 hover:bg-amber-400"
					>
						Próximo (Enter)
					</button>
				</div>
			{/if}
		</div>

		<button
			type="button"
			onclick={finish}
			class="mt-6 rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"
		>
			Terminar sessão
		</button>
	{/if}
</div>
