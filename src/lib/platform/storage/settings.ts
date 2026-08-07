/**
 * Settings persistence. Few, small values read once at startup — plain
 * `localStorage`, synchronous, no schema migration machinery (ARCHITECTURE
 * D-8). Session history is a different problem and lives in `storage/history.ts`.
 */

import type { KeyerMode } from '../../morse/keyer';
import { clampSpeed, DEFAULT_SPEED, type SpeedSettings } from '../../morse/timing';
import { DEFAULT_KEY_BINDING, type KeyBinding } from '../input/keyboard';

export const MIN_FREQUENCY_HZ = 400;
export const MAX_FREQUENCY_HZ = 1000;
const DEFAULT_FREQUENCY_HZ = 600;
const DEFAULT_VOLUME = 0.3;
const KEYER_MODES: readonly KeyerMode[] = ['straight', 'iambic-a', 'iambic-b'];

export interface AppSettings {
	speed: SpeedSettings;
	/** Sidetone frequency, in Hz. RF-7.2: 400–1000, default 600. */
	frequencyHz: number;
	/** 0–1. */
	volume: number;
	/** RF-4.2, 7.4: which keyer `/send` and `/learn`-style keying surfaces use. */
	keyerMode: KeyerMode;
	/** RF-7.3: `KeyboardEvent.code` bound to each of straight/dit/dah. */
	keyBinding: KeyBinding;
}

export const DEFAULT_SETTINGS: AppSettings = {
	speed: DEFAULT_SPEED,
	frequencyHz: DEFAULT_FREQUENCY_HZ,
	volume: DEFAULT_VOLUME,
	keyerMode: 'straight',
	keyBinding: DEFAULT_KEY_BINDING
};

const STORAGE_KEY = 'morse-training:settings:v1';

function clampFrequency(hz: number): number {
	return Math.min(Math.max(hz, MIN_FREQUENCY_HZ), MAX_FREQUENCY_HZ);
}

function clampVolume(v: number): number {
	return Math.min(Math.max(v, 0), 1);
}

function sanitizeKeyBinding(raw: unknown): KeyBinding {
	const v = raw as Partial<KeyBinding> | null | undefined;
	return {
		straight: typeof v?.straight === 'string' && v.straight !== '' ? v.straight : DEFAULT_KEY_BINDING.straight,
		ditPaddle:
			typeof v?.ditPaddle === 'string' && v.ditPaddle !== '' ? v.ditPaddle : DEFAULT_KEY_BINDING.ditPaddle,
		dahPaddle:
			typeof v?.dahPaddle === 'string' && v.dahPaddle !== '' ? v.dahPaddle : DEFAULT_KEY_BINDING.dahPaddle
	};
}

/** Best-effort parse: anything missing or malformed falls back to the default. */
function sanitize(raw: unknown): AppSettings {
	const value = raw as Partial<AppSettings> | null;
	const speed = value?.speed;
	return {
		speed: clampSpeed({
			charWpm: speed?.charWpm ?? DEFAULT_SETTINGS.speed.charWpm,
			effectiveWpm: speed?.effectiveWpm ?? DEFAULT_SETTINGS.speed.effectiveWpm
		}),
		frequencyHz: clampFrequency(value?.frequencyHz ?? DEFAULT_SETTINGS.frequencyHz),
		volume: clampVolume(value?.volume ?? DEFAULT_SETTINGS.volume),
		keyerMode: KEYER_MODES.includes(value?.keyerMode as KeyerMode)
			? (value!.keyerMode as KeyerMode)
			: DEFAULT_SETTINGS.keyerMode,
		keyBinding: sanitizeKeyBinding(value?.keyBinding)
	};
}

export function loadSettings(): AppSettings {
	if (typeof localStorage === 'undefined') return DEFAULT_SETTINGS;
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		return raw ? sanitize(JSON.parse(raw)) : DEFAULT_SETTINGS;
	} catch {
		return DEFAULT_SETTINGS;
	}
}

export function saveSettings(settings: AppSettings): void {
	if (typeof localStorage === 'undefined') return;
	localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
