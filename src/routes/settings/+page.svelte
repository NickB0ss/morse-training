<script lang="ts">
	import SpeedControl from '$lib/components/SpeedControl.svelte';
	import { encodeChar } from '$lib/morse/encode';
	import type { KeyerMode } from '$lib/morse/keyer';
	import { resumeAudio } from '$lib/platform/audio/context';
	import { TimelinePlayer } from '$lib/platform/audio/player';
	import { DEFAULT_KEY_BINDING, type KeyBinding } from '$lib/platform/input/keyboard';
	import { MAX_FREQUENCY_HZ, MIN_FREQUENCY_HZ } from '$lib/platform/storage/settings';
	import { progressStore } from '$lib/stores/progress.svelte';
	import { settings } from '$lib/stores/settings.svelte';

	const player = new TimelinePlayer();

	const KEYER_MODE_LABEL: Record<KeyerMode, string> = {
		straight: 'Straight key',
		'iambic-a': 'Paddle iâmbico — modo A',
		'iambic-b': 'Paddle iâmbico — modo B'
	};
	const BINDING_LABEL: Record<keyof KeyBinding, string> = {
		straight: 'Straight key',
		ditPaddle: 'Pá de dit',
		dahPaddle: 'Pá de dah'
	};

	let importStatus = $state<'idle' | 'ok' | 'error'>('idle');
	let confirmingClear = $state(false);
	let fileInput: HTMLInputElement | undefined;
	let listeningFor = $state<keyof KeyBinding | null>(null);

	function codeLabel(code: string): string {
		return code.replace(/^Key/, '').replace(/^Digit/, '');
	}

	function startRemap(field: keyof KeyBinding): void {
		listeningFor = field;
	}

	function onRemapKeydown(e: KeyboardEvent): void {
		if (!listeningFor) return;
		e.preventDefault();
		if (e.key === 'Escape') {
			listeningFor = null;
			return;
		}
		settings.setKeyBinding({ ...settings.keyBinding, [listeningFor]: e.code });
		listeningFor = null;
	}

	function resetBindings(): void {
		settings.setKeyBinding(DEFAULT_KEY_BINDING);
	}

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

<svelte:window onkeydown={onRemapKeydown} />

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
	<h2 class="text-sm font-medium tracking-wider text-slate-300 uppercase">Chave</h2>
	<div class="mt-4 space-y-4">
		<div>
			<label for="keyer-mode" class="block text-sm font-medium text-slate-300">Tipo de chave</label>
			<select
				id="keyer-mode"
				value={settings.keyerMode}
				onchange={(e) => settings.setKeyerMode((e.currentTarget as HTMLSelectElement).value as KeyerMode)}
				class="mt-2 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
			>
				{#each Object.entries(KEYER_MODE_LABEL) as [value, label] (value)}
					<option {value}>{label}</option>
				{/each}
			</select>
			<p class="mt-1 text-xs text-slate-500">
				Modo A não emite o elemento extra de um toque na pá oposta feito e solto durante o
				elemento em curso; modo B emite.
			</p>
		</div>

		<div>
			<p class="text-sm font-medium text-slate-300">Teclas</p>
			<ul class="mt-2 space-y-2">
				{#each Object.entries(BINDING_LABEL) as [field, label] (field)}
					<li class="flex items-center justify-between gap-3 text-sm">
						<span class="text-slate-400">{label}</span>
						<button
							type="button"
							onclick={() => startRemap(field as keyof KeyBinding)}
							class="rounded border px-2 py-1 font-mono {listeningFor === field
								? 'border-amber-400 text-amber-300'
								: 'border-slate-700 text-slate-200 hover:bg-slate-800'}"
						>
							{listeningFor === field
								? 'Pressione uma tecla…'
								: codeLabel(settings.keyBinding[field as keyof KeyBinding])}
						</button>
					</li>
				{/each}
			</ul>
			<button
				type="button"
				onclick={resetBindings}
				class="mt-3 text-xs text-slate-500 hover:text-slate-300"
			>
				Restaurar teclas padrão
			</button>
		</div>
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

<p class="mt-8 max-w-md text-sm text-slate-500">Duração padrão de sessão chega numa próxima fase.</p>
