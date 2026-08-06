/**
 * Live tone for keying (ARCHITECTURE D-3): one oscillator, alive for the
 * whole session, gated by ramping its gain up and down. Creating and
 * destroying an `OscillatorNode` per element allocates on the critical path
 * and clicks; a gate does neither.
 */

import { getAudioContext } from './context';

/** Ramp time for the gate. A hard step in gain is an audible click (RNF-2.1). */
const RAMP_S = 0.005;

const DEFAULT_FREQUENCY_HZ = 600;
const DEFAULT_VOLUME = 0.3;

export class Sidetone {
	private gainNode: GainNode | undefined;
	private osc: OscillatorNode | undefined;
	private frequencyHz: number;
	private volume: number;

	constructor(opts: { frequencyHz?: number; volume?: number } = {}) {
		this.frequencyHz = opts.frequencyHz ?? DEFAULT_FREQUENCY_HZ;
		this.volume = opts.volume ?? DEFAULT_VOLUME;
	}

	/**
	 * Fetched lazily, not stored at construction time: like `TimelinePlayer`,
	 * `Sidetone` can be instantiated during SSR (a component's script body runs
	 * there too), and `AudioContext` does not exist outside a browser.
	 */
	private get ctx(): AudioContext {
		return getAudioContext();
	}

	/** Starts the oscillator with the gate closed. Idempotent. */
	start(): void {
		if (this.osc) return;
		const ctx = this.ctx;
		const gain = ctx.createGain();
		gain.gain.value = 0;
		gain.connect(ctx.destination);

		const osc = ctx.createOscillator();
		osc.type = 'sine';
		osc.frequency.value = this.frequencyHz;
		osc.connect(gain);
		osc.start();

		this.gainNode = gain;
		this.osc = osc;
	}

	/** Opens or closes the gate with a 5 ms ramp, at `atTime` (default: now). No-op before `start()`. */
	gate(on: boolean, atTime?: number): void {
		if (!this.gainNode) return;
		const t = atTime ?? this.ctx.currentTime;
		const target = on ? this.volume : 0;
		this.gainNode.gain.cancelScheduledValues(t);
		this.gainNode.gain.setValueAtTime(this.gainNode.gain.value, t);
		this.gainNode.gain.linearRampToValueAtTime(target, t + RAMP_S);
	}

	setFrequency(hz: number): void {
		this.frequencyHz = hz;
		this.osc?.frequency.setValueAtTime(hz, this.ctx.currentTime);
	}

	setVolume(v: number): void {
		this.volume = v;
	}

	stop(): void {
		this.osc?.stop();
		this.osc?.disconnect();
		this.gainNode?.disconnect();
		this.osc = undefined;
		this.gainNode = undefined;
	}
}
