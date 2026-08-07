<script lang="ts">
	import MorsePattern from '$lib/components/MorsePattern.svelte';
	import { CHARACTERS, type CharacterKind, type MorseCharacter } from '$lib/morse/alphabet';
	import { normalizePattern } from '$lib/morse/decode';
	import { encodeChar, encodeText, textToPattern } from '$lib/morse/encode';
	import { ABBREVIATIONS, Q_CODES, type QCode } from '$lib/morse/qcodes';
	import { resumeAudio } from '$lib/platform/audio/context';
	import { TimelinePlayer } from '$lib/platform/audio/player';
	import { settings } from '$lib/stores/settings.svelte';

	const player = new TimelinePlayer();
	let playing = $state<string | null>(null);

	async function play(char: string) {
		await resumeAudio();
		playing = char;
		await player.play(encodeChar(char, settings.speed), {
			frequencyHz: settings.frequencyHz,
			volume: settings.volume
		});
		if (playing === char) playing = null;
	}

	async function playWord(code: string) {
		await resumeAudio();
		playing = code;
		await player.play(encodeText(code, settings.speed), {
			frequencyHz: settings.frequencyHz,
			volume: settings.volume
		});
		if (playing === code) playing = null;
	}

	const GROUPS: { kind: CharacterKind; title: string; note?: string }[] = [
		{ kind: 'letter', title: 'Letras' },
		{ kind: 'digit', title: 'Números' },
		{ kind: 'punctuation', title: 'Pontuação' },
		{
			kind: 'prosign',
			title: 'Prosigns',
			note: 'Enviados como um caractere único, sem pausa entre os elementos.'
		}
	];

	let query = $state('');

	/** Uppercase and strip accents, so "virgula" acha "vírgula". */
	function fold(text: string): string {
		return text
			.toUpperCase()
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '');
	}

	const term = $derived(fold(query.trim()));
	/** A query made only of dots and dashes searches patterns, not characters. */
	const patternTerm = $derived(/^[.\-·•∙–—_]+$/.test(term) ? normalizePattern(term) : '');

	function matches(c: MorseCharacter): boolean {
		if (term === '') return true;
		if (patternTerm !== '') return c.pattern.startsWith(patternTerm);
		return fold(c.char).includes(term) || (c.name !== undefined && fold(c.name).includes(term));
	}

	const results = $derived(CHARACTERS.filter(matches));
	const groups = $derived(
		GROUPS.map((group) => ({
			...group,
			items: results.filter((c) => c.kind === group.kind)
		})).filter((group) => group.items.length > 0)
	);

	function matchesQCode(q: QCode): boolean {
		if (term === '') return true;
		return fold(q.code).includes(term) || fold(q.meaning).includes(term);
	}
	const qResults = $derived(Q_CODES.filter(matchesQCode));
	const abbrResults = $derived(ABBREVIATIONS.filter(matchesQCode));
</script>

<svelte:head><title>Referência · Morse Training</title></svelte:head>

<h1 class="text-3xl font-semibold text-slate-100">Referência</h1>
<p class="mt-3 max-w-2xl text-slate-400">
	A tabela completa do código Morse internacional, para consulta.
</p>

<!-- RF-6.5: o usuário precisa saber por que a tabela vive longe do treino. -->
<aside class="mt-6 max-w-2xl rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
	<h2 class="font-medium text-amber-300">Não use esta página para treinar</h2>
	<p class="mt-2 text-slate-300">
		Morse se aprende como <strong class="text-slate-100">som</strong>, não como desenho. Quem
		memoriza a tabela traduz mentalmente "ponto-traço → A" — funciona até uns 10 WPM e depois trava,
		porque a tradução consciente não acompanha. É um hábito difícil de desaprender.
	</p>
	<p class="mt-2 text-slate-300">
		Por isso nenhuma tela de treino mostra padrões. Esta página é para tirar dúvida e matar
		curiosidade, não para estudar.
	</p>
</aside>

<div class="mt-8 max-w-md">
	<label for="reference-search" class="block text-sm font-medium text-slate-300">
		Buscar por caractere, nome ou padrão
	</label>
	<input
		id="reference-search"
		type="search"
		bind:value={query}
		placeholder="A, 7, interrogação, -.-"
		autocomplete="off"
		spellcheck="false"
		class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 placeholder:text-slate-600"
	/>
	<p class="mt-2 text-xs text-slate-500" role="status">
		{#if term === ''}
			{CHARACTERS.length} caracteres na tabela. Clique em um para ouvir o som.
		{:else if results.length + qResults.length + abbrResults.length === 0}
			Nada encontrado para "{query.trim()}".
		{:else}
			{results.length + qResults.length + abbrResults.length}
			{results.length + qResults.length + abbrResults.length === 1
				? 'resultado'
				: 'resultados'}{patternTerm !== ''
				? ` para padrões começando em ${patternTerm}`
				: ''}.
		{/if}
	</p>
</div>

{#each groups as group (group.kind)}
	<section class="mt-10">
		<h2 class="text-sm font-medium tracking-wider text-slate-400 uppercase">{group.title}</h2>
		{#if group.note}
			<p class="mt-1 text-sm text-slate-500">{group.note}</p>
		{/if}

		<ul class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
			{#each group.items as item (item.char)}
				<li>
					<button
						type="button"
						onclick={() => play(item.char)}
						aria-label="Tocar {item.name ?? item.char}"
						class="flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors {playing ===
						item.char
							? 'border-amber-400/60 bg-amber-500/10'
							: 'border-slate-800 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-900'}"
					>
						<div class="min-w-0">
							<span class="font-mono text-lg font-semibold text-slate-100">{item.char}</span>
							{#if item.name}
								<span class="block truncate text-xs text-slate-500">{item.name}</span>
							{/if}
						</div>
						<div class="flex shrink-0 flex-col items-end gap-1">
							<MorsePattern pattern={item.pattern} size="sm" />
							<span class="font-mono text-xs tracking-wider text-slate-400">{item.pattern}</span>
						</div>
					</button>
				</li>
			{/each}
		</ul>
	</section>
{/each}

{#each [{ title: 'Códigos Q', items: qResults }, { title: 'Abreviações', items: abbrResults }] as group (group.title)}
	{#if group.items.length > 0}
		<section class="mt-10">
			<h2 class="text-sm font-medium tracking-wider text-slate-400 uppercase">{group.title}</h2>
			<p class="mt-1 text-sm text-slate-500">
				Não são caracteres individuais — palavras enviadas por extenso, comuns em um QSO real
				(RF-6.3).
			</p>
			<ul class="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
				{#each group.items as item (item.code)}
					<li>
						<button
							type="button"
							onclick={() => playWord(item.code)}
							aria-label="Tocar {item.code}: {item.meaning}"
							class="flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors {playing ===
							item.code
								? 'border-amber-400/60 bg-amber-500/10'
								: 'border-slate-800 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-900'}"
						>
							<div class="min-w-0">
								<span class="font-mono text-lg font-semibold text-slate-100">{item.code}</span>
								<span class="block truncate text-xs text-slate-500">{item.meaning}</span>
							</div>
							<span class="shrink-0 font-mono text-xs tracking-wider text-slate-400"
								>{textToPattern(item.code)}</span
							>
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/each}
