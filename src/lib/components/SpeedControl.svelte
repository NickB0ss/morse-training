<script lang="ts">
	/**
	 * Character and effective (Farnsworth) speed, with the RF-7.1 trap built
	 * in: the effective slider's own max always tracks the character speed, so
	 * the UI cannot express `effectiveWpm > charWpm`.
	 */
	import {
		MAX_CHAR_WPM,
		MIN_CHAR_WPM,
		MIN_EFFECTIVE_WPM,
		clampSpeed,
		type SpeedSettings
	} from '$lib/morse/timing';

	let { speed, onChange }: { speed: SpeedSettings; onChange: (speed: SpeedSettings) => void } =
		$props();

	function inputValue(e: Event): number {
		return Number((e.currentTarget as HTMLInputElement).value);
	}
</script>

<div class="space-y-4">
	<div>
		<label for="char-wpm" class="flex justify-between text-sm font-medium text-slate-300">
			<span>Velocidade do caractere</span>
			<span class="font-mono text-slate-400">{speed.charWpm} WPM</span>
		</label>
		<input
			id="char-wpm"
			type="range"
			min={MIN_CHAR_WPM}
			max={MAX_CHAR_WPM}
			step="1"
			value={speed.charWpm}
			oninput={(e) => onChange(clampSpeed({ ...speed, charWpm: inputValue(e) }))}
			class="mt-2 w-full accent-amber-400"
		/>
		<p class="mt-1 text-xs text-slate-500">Nunca abaixo de {MIN_CHAR_WPM} WPM — ver docs/SPEC §1.1.</p>
	</div>

	<div>
		<label for="effective-wpm" class="flex justify-between text-sm font-medium text-slate-300">
			<span>Velocidade efetiva (Farnsworth)</span>
			<span class="font-mono text-slate-400">{speed.effectiveWpm} WPM</span>
		</label>
		<input
			id="effective-wpm"
			type="range"
			min={MIN_EFFECTIVE_WPM}
			max={speed.charWpm}
			step="1"
			value={speed.effectiveWpm}
			oninput={(e) => onChange(clampSpeed({ ...speed, effectiveWpm: inputValue(e) }))}
			class="mt-2 w-full accent-amber-400"
		/>
		<p class="mt-1 text-xs text-slate-500">O espaço entre caracteres estica; o som do caractere não muda.</p>
	</div>
</div>
