/**
 * Reactive settings, persisted on every change (ARCHITECTURE camada 2).
 * No business rule lives here: clamping is `morse/timing`'s and
 * `platform/storage/settings`'s job, this just holds state and delegates.
 */

import { clampSpeed, type SpeedSettings } from '../morse/timing';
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

	get speed(): SpeedSettings {
		return this.#speed;
	}

	get frequencyHz(): number {
		return this.#frequencyHz;
	}

	get volume(): number {
		return this.#volume;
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

	#persist(): void {
		saveSettings({ speed: this.#speed, frequencyHz: this.#frequencyHz, volume: this.#volume });
	}
}

export const settings = new SettingsStore();
