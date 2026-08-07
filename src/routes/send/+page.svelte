<script lang="ts">
	/**
	 * Transmission drill (RF-4.1, 4.4, 4.5): the site asks for a target,
	 * listens to the keying, decodes it live, and scores the result. "Livre"
	 * mode drops the target and the score — it only decodes, for practicing a
	 * clean fist without pressure (RF-4.7). Straight key since fase 2; iambic
	 * A/B since fase 5 (RF-4.2), switched in `/settings` — `KeyInput` picks
	 * straight vs. paddle from `settings.keyerMode`, this page never touches
	 * `Keyer` directly for either.
	 *
	 * Live decoding rebuilds a `TimelineEvent[]` from the keyer's own elements
	 * every animation frame and re-runs `decodeTimeline` on it — the same pure
	 * decoder `encodeText` output round-trips through in the unit tests, and
	 * mode-agnostic: `KeyedElement` looks the same whether a human held a
	 * straight key or an electronic keyer state machine generated it from two
	 * paddles. A trailing-silence event is appended so a word gap shows up as
	 * soon as the user pauses, without waiting on an element that may never
	 * come.
	 */
	import DiffView from '$lib/components/DiffView.svelte';
	import KeyInput from '$lib/components/KeyInput.svelte';
	import SpeedControl from '$lib/components/SpeedControl.svelte';
	import { CHARACTERS } from '$lib/morse/alphabet';
	import { randomChars } from '$lib/morse/content';
	import { decodeTimeline } from '$lib/morse/decode';
	import { elementsToTimelineEvents, type KeyerSnapshot } from '$lib/morse/keyer';
	import { alignAttempts, scoreSession, type SessionResult } from '$lib/morse/session';
	import { progressStore } from '$lib/stores/progress.svelte';
	import { settings } from '$lib/stores/settings.svelte';

	const LETTERS = CHARACTERS.filter((c) => c.kind === 'letter').map((c) => c.char);
	const DIGITS = CHARACTERS.filter((c) => c.kind === 'digit').map((c) => c.char);

	const CHARSET_OPTIONS = [
		{ id: 'letters', label: 'Letras', chars: LETTERS },
		{ id: 'digits', label: 'Números', chars: DIGITS },
		{ id: 'all', label: 'Letras e números', chars: [...LETTERS, ...DIGITS] }
	] as const;

	const TARGET_LENGTHS = [4, 6, 8] as const;

	type Mode = 'target' | 'free';
	type Phase = 'idle' | 'keying' | 'result';

	let mode = $state<Mode>('target');
	let charsetId = $state<(typeof CHARSET_OPTIONS)[number]['id']>('letters');
	let targetLength = $state<(typeof TARGET_LENGTHS)[number]>(6);
	let phase = $state<Phase>('idle');
	let target = $state('');
	let decodedText = $state('');
	let currentPattern = $state('');
	let result = $state<SessionResult | null>(null);
	let startedAt = 0;

	const charset = $derived(CHARSET_OPTIONS.find((o) => o.id === charsetId)!.chars);

	function newTarget(): string {
		return randomChars({ charset, count: targetLength });
	}

	function start(): void {
		target = mode === 'target' ? newTarget() : '';
		decodedText = '';
		currentPattern = '';
		result = null;
		startedAt = Date.now();
		phase = 'keying';
	}

	function onSnapshot(snapshot: KeyerSnapshot, timeMs: number): void {
		currentPattern = snapshot.currentPattern;

		const last = snapshot.elements.at(-1);
		const trailingSilenceMs =
			!snapshot.toneOn && last ? timeMs - (last.startMs + last.durMs) : 0;
		const events = elementsToTimelineEvents(snapshot.elements, trailingSilenceMs);
		decodedText = decodeTimeline(events, { speed: settings.speed })
			.map((d) => d.char)
			.join('');
	}

	function finish(): void {
		if (mode === 'target') {
			const sent = target.replace(/ /g, '');
			const answer = decodedText.replace(/ /g, '');
			const attempts = alignAttempts(sent, answer);
			result = scoreSession(attempts, {
				mode: 'send',
				startedAt,
				durationMs: Date.now() - startedAt,
				speed: settings.speed
			});
			void progressStore.addSession(result);
		}
		phase = 'result';
	}
</script>

<svelte:head><title>Transmitir · Morse Training</title></svelte:head>

<h1 class="text-3xl font-semibold text-slate-100">Transmitir</h1>
<p class="mt-3 max-w-2xl text-slate-400">
	Chaveie com straight key ou paddle iâmbico (escolha o tipo e as teclas em
	<a href="/settings" class="text-amber-300 hover:underline">Configurações</a>), pelo teclado ou por
	toque. O site mostra o que entendeu do seu chaveamento — não o que era esperado — porque é assim
	que você percebe se o seu punho está errado.
</p>

{#if phase === 'idle'}
	<div class="mt-8 grid max-w-xl gap-6 sm:grid-cols-2">
		<div>
			<label for="send-mode" class="block text-sm font-medium text-slate-300">Modo</label>
			<select
				id="send-mode"
				bind:value={mode}
				class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
			>
				<option value="target">Com alvo</option>
				<option value="free">Livre — só decodifica</option>
			</select>
		</div>
		{#if mode === 'target'}
			<div>
				<label for="charset" class="block text-sm font-medium text-slate-300">Conjunto</label>
				<select
					id="charset"
					bind:value={charsetId}
					class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
				>
					{#each CHARSET_OPTIONS as opt (opt.id)}
						<option value={opt.id}>{opt.label}</option>
					{/each}
				</select>
			</div>
			<div>
				<label for="target-length" class="block text-sm font-medium text-slate-300">
					Caracteres no alvo
				</label>
				<select
					id="target-length"
					bind:value={targetLength}
					class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
				>
					{#each TARGET_LENGTHS as n (n)}
						<option value={n}>{n}</option>
					{/each}
				</select>
			</div>
		{/if}
	</div>

	<div class="mt-6 max-w-xl rounded-lg border border-slate-800 bg-slate-900/40 p-4">
		<SpeedControl speed={settings.speed} onChange={(s) => settings.setSpeed(s)} />
	</div>

	<button
		type="button"
		onclick={start}
		class="mt-8 rounded-md bg-amber-500 px-4 py-2 font-medium text-slate-950 transition-colors hover:bg-amber-400"
	>
		Começar
	</button>
{:else if phase === 'keying'}
	<div class="mt-8 max-w-xl space-y-6">
		{#if mode === 'target'}
			<div>
				<p class="text-sm font-medium text-slate-300">Transmita:</p>
				<p class="mt-1 font-mono text-3xl tracking-widest text-amber-300">{target}</p>
			</div>
		{/if}

		{#key settings.keyerMode}
			<KeyInput
				mode={settings.keyerMode}
				keyBinding={settings.keyBinding}
				speed={settings.speed}
				frequencyHz={settings.frequencyHz}
				volume={settings.volume}
				{onSnapshot}
			/>
		{/key}

		<div class="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
			<p class="text-xs tracking-wide text-slate-500 uppercase">Entendido</p>
			<p class="mt-1 min-h-[2.5rem] font-mono text-xl text-slate-100" role="status" aria-live="polite">
				{decodedText || '·'}
			</p>
			{#if currentPattern}
				<p class="mt-2 font-mono text-sm text-slate-500">
					formando: <span class="text-slate-300">{currentPattern}</span>
				</p>
			{/if}
		</div>

		<button
			type="button"
			onclick={finish}
			class="rounded-md bg-amber-500 px-4 py-2 font-medium text-slate-950 transition-colors hover:bg-amber-400"
		>
			Finalizar
		</button>
	</div>
{:else if phase === 'result'}
	<div class="mt-8 max-w-xl">
		{#if mode === 'target' && result}
			<p class="text-lg text-slate-100">
				Precisão: <span class="font-mono font-semibold text-amber-300"
					>{Math.round(result.accuracy * 100)}%</span
				>
			</p>
			<div class="mt-4">
				<DiffView attempts={result.attempts} />
			</div>
		{:else}
			<p class="text-sm font-medium text-slate-300">Você chaveou:</p>
			<p class="mt-1 font-mono text-xl text-slate-100">{decodedText || '·'}</p>
		{/if}
		<button
			type="button"
			onclick={start}
			class="mt-6 rounded-md bg-amber-500 px-4 py-2 font-medium text-slate-950 transition-colors hover:bg-amber-400"
		>
			{mode === 'target' ? 'Próxima rodada' : 'Chavear de novo'}
		</button>
	</div>
{/if}
