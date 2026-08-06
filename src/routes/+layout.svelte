<script lang="ts">
	import { page } from '$app/state';
	import favicon from '$lib/assets/favicon.svg';
	import { NAV_ITEMS } from '$lib/navigation';
	import '../app.css';

	let { children } = $props();

	const current = $derived(page.url.pathname.replace(/(.)\/$/, '$1'));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="flex min-h-screen flex-col">
	<header class="sticky top-0 z-10 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
		<div class="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
			<a href="/" class="flex shrink-0 items-center gap-2 font-mono text-sm tracking-widest">
				<span class="text-amber-400" aria-hidden="true">·−</span>
				<span class="font-semibold text-slate-100">MORSE</span>
			</a>

			<nav aria-label="Principal" class="-mx-1 overflow-x-auto">
				<ul class="flex gap-1 text-sm whitespace-nowrap">
					{#each NAV_ITEMS as item (item.href)}
						{@const active = current === item.href}
						<li>
							<a
								href={item.href}
								aria-current={active ? 'page' : undefined}
								class="block rounded-md px-2.5 py-1.5 transition-colors {active
									? 'bg-slate-800 font-medium text-amber-300'
									: 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'}"
							>
								{item.label}
							</a>
						</li>
					{/each}
				</ul>
			</nav>
		</div>
	</header>

	<main class="mx-auto w-full max-w-5xl grow px-4 py-8">
		{@render children()}
	</main>

	<footer class="border-t border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
		Treino de código Morse — tudo roda no seu navegador, nada é enviado para lugar nenhum.
	</footer>
</div>
