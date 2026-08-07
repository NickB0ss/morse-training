<script lang="ts">
	import SpeedControl from '$lib/components/SpeedControl.svelte';
	import { encodeChar } from '$lib/morse/encode';
	import { resumeAudio } from '$lib/platform/audio/context';
	import { TimelinePlayer } from '$lib/platform/audio/player';
	import { MAX_FREQUENCY_HZ, MIN_FREQUENCY_HZ } from '$lib/platform/storage/settings';
	import { progressStore } from '$lib/stores/progress.svelte';
	import { settings } from '$lib/stores/settings.svelte';

	const player = new TimelinePlayer();

	let importStatus = $state<'idle' | 'ok' | 'error'>('idle');
	let confirmingClear = $state(false);
	let fileInput: HTMLInputElement | undefined;

	function inputValue(e: Event): number {
		return Number((e.currentTarget as HTMLInputElement).value);
	}

	async function testTone() {
		await resumeAudio();
		await player.play(encodeChar('E', settings.speed), {
			frequencyHz: settings.frequencyHz,
			volume: settings.volume
		});
	}

	async function exportData(): Promise<void> {
		const json = await progressStore.exportData();
		const blob = new Blob([json], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `morse-training-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(url);
	}

	async function importData(e: Event): Promise<void> {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		try {
			await progressStore.importData(await file.text());
			importStatus = 'ok';
		} catch {
			importStatus = 'error';
		} finally {
			if (fileInput) fileInput.value = '';
		}
	}

	async function clearData(): Promise<void> {
		await progressStore.clearAll();
		confirmingClear = false;
		importStatus = 'idle';
	}
</script>

<svelte:head><title>Configurações · Morse Training</title></svelte:head>

<h1 class="text-3xl font-semibold text-slate-100">Configurações</h1>
<p class="mt-3 max-w-2xl text-slate-400">
	Velocidade e som do treino. Tudo fica salvo só no seu navegador.
</p>

<section class="mt-8 max-w-md rounded-lg border border-slate-800 bg-slate-900/40 p-5">
	<h2 class="text-sm font-medium tracking-wider text-slate-300 uppercase">Velocidade</h2>
	<div class="mt-4">
		<SpeedControl speed={settings.speed} onChange={(s) => settings.setSpeed(s)} />
	</div>
</section>

<section class="mt-6 max-w-md rounded-lg border border-slate-800 bg-slate-900/40 p-5">
	<h2 class="text-sm font-medium tracking-wider text-slate-300 uppercase">Som</h2>
	<div class="mt-4 space-y-4">
		<div>
			<label for="frequency" class="flex justify-between text-sm font-medium text-slate-300">
				<span>Frequência do tom</span>
				<span class="font-mono text-slate-400">{settings.frequencyHz} Hz</span>
			</label>
			<input
				id="frequency"
				type="range"
				min={MIN_FREQUENCY_HZ}
				max={MAX_FREQUENCY_HZ}
				step="10"
				value={settings.frequencyHz}
				oninput={(e) => settings.setFrequency(inputValue(e))}
				class="mt-2 w-full accent-amber-400"
			/>
		</div>

		<div>
			<label for="volume" class="flex justify-between text-sm font-medium text-slate-300">
				<span>Volume</span>
				<span class="font-mono text-slate-400">{Math.round(settings.volume * 100)}%</span>
			</label>
			<input
				id="volume"
				type="range"
				min="0"
				max="1"
				step="0.01"
				value={settings.volume}
				oninput={(e) => settings.setVolume(inputValue(e))}
				class="mt-2 w-full accent-amber-400"
			/>
		</div>

		<button
			type="button"
			onclick={testTone}
			class="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 transition-colors hover:bg-slate-800"
		>
			Testar som
		</button>
	</div>
</section>

<section class="mt-6 max-w-md rounded-lg border border-slate-800 bg-slate-900/40 p-5">
	<h2 class="text-sm font-medium tracking-wider text-slate-300 uppercase">Dados</h2>
	<p class="mt-2 text-sm text-slate-500">
		Progresso Koch e histórico de sessões ficam só no seu navegador (RNF-3.1). Exporte para não
		perder ao trocar de máquina ou limpar dados do site.
	</p>
	<div class="mt-4 flex flex-wrap gap-2">
		<button
			type="button"
			onclick={exportData}
			class="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 transition-colors hover:bg-slate-800"
		>
			Exportar JSON
		</button>
		<label
			class="cursor-pointer rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 transition-colors hover:bg-slate-800"
		>
			Importar JSON
			<input
				bind:this={fileInput}
				type="file"
				accept="application/json"
				onchange={importData}
				class="hidden"
			/>
		</label>
	</div>
	{#if importStatus === 'ok'}
		<p class="mt-2 text-sm text-emerald-400">Importado com sucesso.</p>
	{:else if importStatus === 'error'}
		<p class="mt-2 text-sm text-red-400">Não foi possível ler esse arquivo.</p>
	{/if}

	<div class="mt-5 border-t border-slate-800 pt-4">
		{#if confirmingClear}
			<p class="text-sm text-red-300">Apagar todo o progresso e histórico? Não dá para desfazer.</p>
			<div class="mt-2 flex gap-2">
				<button
					type="button"
					onclick={clearData}
					class="rounded-md bg-red-500 px-3 py-1.5 text-sm font-medium text-slate-950 hover:bg-red-400"
				>
					Apagar tudo
				</button>
				<button
					type="button"
					onclick={() => (confirmingClear = false)}
					class="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"
				>
					Cancelar
				</button>
			</div>
		{:else}
			<button
				type="button"
				onclick={() => (confirmingClear = true)}
				class="text-sm text-red-400 hover:text-red-300"
			>
				Apagar todos os dados
			</button>
		{/if}
	</div>
</section>

<p class="mt-8 max-w-md text-sm text-slate-500">
	Tipo de chave, remapeamento de teclas e modo iâmbico chegam na fase 5.
</p>
