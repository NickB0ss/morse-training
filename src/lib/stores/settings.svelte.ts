/**
 * Reactive settings, persisted on every change (ARCHITECTURE camada 2).
 * No business rule lives here: clamping is `morse/timing`'s and
 * `platform/storage/settings`'s job, this just holds state and delegates.
 */

import type { KeyerMode } from '../morse/keyer';
import { clampSpeed, type SpeedSettings } from '../morse/timing';
import type { KeyBinding } from '../platform/input/keyboard';
import {
	loadSettings,
	saveSettings,
	MAX_FREQUENCY_HZ,
	MIN_FREQUENCY_HZ
} from '../platform/storage/settings';

const initial = loadSettings();

class SettingsStore {
	#speed = $state<SpeedSettings>(initial.speed);
	#frequencyHz = $state<number>(initial.frequencyHz);
	#volume = $state<number>(initial.volume);
	#keyerMode = $state<KeyerMode>(initial.keyerMode);
	#keyBinding = $state<KeyBinding>(initial.keyBinding);

	get speed(): SpeedSettings {
		return this.#speed;
	}

	get frequencyHz(): number {
		return this.#frequencyHz;
	}

	get volume(): number {
		return this.#volume;
	}

	get keyerMode(): KeyerMode {
		return this.#keyerMode;
	}

	get keyBinding(): KeyBinding {
		return this.#keyBinding;
	}

	setSpeed(speed: SpeedSettings): void {
		this.#speed = clampSpeed(speed);
		this.#persist();
	}

	setFrequency(hz: number): void {
		this.#frequencyHz = Math.min(Math.max(hz, MIN_FREQUENCY_HZ), MAX_FREQUENCY_HZ);
		this.#persist();
	}

	setVolume(v: number): void {
		this.#volume = Math.min(Math.max(v, 0), 1);
		this.#persist();
	}

	setKeyerMode(mode: KeyerMode): void {
		this.#keyerMode = mode;
		this.#persist();
	}

	setKeyBinding(binding: KeyBinding): void {
		this.#keyBinding = binding;
		this.#persist();
	}

	#persist(): void {
		saveSettings({
			speed: this.#speed,
			frequencyHz: this.#frequencyHz,
			volume: this.#volume,
			keyerMode: this.#keyerMode,
			keyBinding: this.#keyBinding
		});
	}
}

export const settings = new SettingsStore();
