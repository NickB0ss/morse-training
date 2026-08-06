<script lang="ts">
	/**
	 * Sent x typed alignment (RF-3.3): correct, substituted, missing and extra
	 * characters, each marked distinctly — never by color alone (RNF-4.4).
	 */
	import type { Attempt } from '$lib/morse/session';

	let { attempts }: { attempts: readonly Attempt[] } = $props();

	type Kind = 'correct' | 'substitution' | 'omission' | 'insertion';

	function kindOf(a: Attempt): Kind {
		if (a.correct) return 'correct';
		if (a.expected === '') return 'insertion';
		if (a.actual === '') return 'omission';
		return 'substitution';
	}

	const STYLE: Record<Kind, string> = {
		correct: 'bg-emerald-500/10 text-emerald-300',
		substitution: 'bg-red-500/10 text-red-300 underline decoration-wavy',
		omission: 'bg-amber-500/10 text-amber-300 border border-dashed border-amber-500/40',
		insertion: 'bg-sky-500/10 text-sky-300 line-through'
	};

	const LABEL: Record<Kind, (a: Attempt) => string> = {
		correct: (a) => `${a.expected}: correto`,
		substitution: (a) => `esperado ${a.expected}, você escreveu ${a.actual}`,
		omission: (a) => `faltou ${a.expected}`,
		insertion: (a) => `sobrou ${a.actual}`
	};

	const items = $derived(attempts.map((a) => ({ attempt: a, kind: kindOf(a) })));
</script>

<div class="flex flex-wrap gap-1 font-mono text-sm" role="list" aria-label="Comparação enviado x digitado">
	{#each items as { attempt, kind }, i (i)}
		<span
			role="listitem"
			title={LABEL[kind](attempt)}
			class="min-w-[1.5em] rounded px-1.5 py-0.5 text-center {STYLE[kind]}"
		>
			{attempt.actual || attempt.expected || '·'}
		</span>
	{/each}
</div>

<ul class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
	<li><span class="rounded px-1 {STYLE.correct}">A</span> correto</li>
	<li><span class="rounded px-1 {STYLE.substitution}">A</span> trocado</li>
	<li><span class="rounded px-1 {STYLE.omission}">A</span> faltou</li>
	<li><span class="rounded px-1 {STYLE.insertion}">A</span> sobrou</li>
</ul>
