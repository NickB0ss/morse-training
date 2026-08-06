<script lang="ts">
	import SpeedControl from '$lib/components/SpeedControl.svelte';
	import { encodeChar } from '$lib/morse/encode';
	import { resumeAudio } from '$lib/platform/audio/context';
	import { TimelinePlayer } from '$lib/platform/audio/player';
	import { MAX_FREQUENCY_HZ, MIN_FREQUENCY_HZ } from '$lib/platform/storage/settings';
	import { settings } from '$lib/stores/settings.svelte';

	const player = new TimelinePlayer();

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

<p class="mt-8 max-w-md text-sm text-slate-500">
	Tipo de chave, remapeamento de teclas e modo iâmbico chegam na fase 2. Duração de sessão e
	exportar, importar ou apagar dados, na fase 4.
</p>
