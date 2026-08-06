<script lang="ts">
	import MorsePattern from '$lib/components/MorsePattern.svelte';
	import { NAV_ITEMS } from '$lib/navigation';
	import { patternOf } from '$lib/morse/alphabet';
	import { durationsFor, DEFAULT_SPEED } from '$lib/morse/timing';

	const screens = NAV_ITEMS.filter((item) => item.href !== '/');
	const wordmark = [...'MORSE'].map((char) => ({ char, pattern: patternOf(char) as string }));
	const d = durationsFor(DEFAULT_SPEED);
	const round = (ms: number) => `${Math.round(ms)} ms`;

	const rows = [
		{ label: 'dit', value: round(d.ditMs) },
		{ label: 'dah', value: round(d.dahMs) },
		{ label: 'gap entre elementos', value: round(d.elementGapMs) },
		{ label: 'gap entre caracteres', value: round(d.charGapMs) },
		{ label: 'gap entre palavras', value: round(d.wordGapMs) }
	];
</script>

<svelte:head><title>Morse Training</title></svelte:head>

<section class="max-w-2xl">
	<span class="flex items-center gap-4" aria-label="MORSE em código">
		{#each wordmark as letter (letter.char)}
			<MorsePattern pattern={letter.pattern} />
		{/each}
	</span>
	<h1 class="mt-4 text-4xl font-semibold text-slate-100">Treino de código Morse</h1>
	<p class="mt-4 text-lg text-slate-400">
		Aprender a <strong class="text-slate-200">receber</strong> — ouvir e escrever — e a
		<strong class="text-slate-200">transmitir</strong> — chavear com timing que o operador do outro
		lado decodifica sem esforço.
	</p>

	<div class="mt-6 flex flex-wrap gap-3">
		<a
			href="/reference"
			class="rounded-md bg-amber-400 px-4 py-2 font-medium text-slate-950 hover:bg-amber-300"
		>
			Ver a referência
		</a>
		<a
			href="https://github.com/NickB0ss/morse-training/blob/main/docs/ROADMAP.md"
			class="rounded-md border border-slate-700 px-4 py-2 font-medium text-slate-300 hover:bg-slate-900"
		>
			Roadmap do projeto
		</a>
	</div>
</section>

<section class="mt-12 grid gap-4 sm:grid-cols-3">
	<article class="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
		<h2 class="font-medium text-slate-100">Método Koch</h2>
		<p class="mt-2 text-sm text-slate-400">
			Dois caracteres, na velocidade final, desde a primeira sessão. Um caractere novo só entra com
			90% de precisão.
		</p>
	</article>
	<article class="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
		<h2 class="font-medium text-slate-100">Farnsworth</h2>
		<p class="mt-2 text-sm text-slate-400">
			O caractere é rápido; o espaço entre eles é esticado. Você ganha tempo para reagir sem
			aprender o som errado.
		</p>
	</article>
	<article class="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
		<h2 class="font-medium text-slate-100">Sem morse devagar</h2>
		<p class="mt-2 text-sm text-slate-400">
			Não existe modo lento, e isso é de propósito: caractere lento ensina um som que depois trava o
			seu progresso.
		</p>
	</article>
</section>

<section class="mt-12 grid gap-8 md:grid-cols-[2fr_1fr]">
	<div>
		<h2 class="text-sm font-medium tracking-wider text-slate-400 uppercase">As telas</h2>
		<ul class="mt-4 space-y-2">
			{#each screens as screen (screen.href)}
				<li>
					<a
						href={screen.href}
						class="flex items-baseline justify-between gap-4 rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-3 hover:border-slate-700 hover:bg-slate-900"
					>
						<span>
							<span class="font-medium text-slate-100">{screen.label}</span>
							<span class="mt-0.5 block text-sm text-slate-500">{screen.summary}</span>
						</span>
						<span
							class="shrink-0 rounded-full px-2 py-0.5 text-xs whitespace-nowrap {screen.phase
								? 'bg-slate-800 text-slate-400'
								: 'bg-emerald-500/15 text-emerald-300'}"
						>
							{screen.phase ?? 'no ar'}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	</div>

	<div>
		<h2 class="text-sm font-medium tracking-wider text-slate-400 uppercase">
			Timing a {DEFAULT_SPEED.charWpm} WPM
		</h2>
		<p class="mt-2 text-sm text-slate-500">
			Com velocidade efetiva de {DEFAULT_SPEED.effectiveWpm} WPM: o caractere não muda, só o espaço
			entre eles.
		</p>
		<dl class="mt-4 divide-y divide-slate-800 rounded-lg border border-slate-800 text-sm">
			{#each rows as row (row.label)}
				<div class="flex items-center justify-between gap-4 px-4 py-2.5">
					<dt class="text-slate-400">{row.label}</dt>
					<dd class="font-mono text-slate-200">{row.value}</dd>
				</div>
			{/each}
		</dl>
	</div>
</section>
