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
	private readonly ctx: AudioContext;
	private readonly gain: GainNode;
	private osc: OscillatorNode | undefined;
	private frequencyHz: number;
	private volume: number;

	constructor(opts: { frequencyHz?: number; volume?: number } = {}) {
		this.ctx = getAudioContext();
		this.frequencyHz = opts.frequencyHz ?? DEFAULT_FREQUENCY_HZ;
		this.volume = opts.volume ?? DEFAULT_VOLUME;
		this.gain = this.ctx.createGain();
		this.gain.gain.value = 0;
		this.gain.connect(this.ctx.destination);
	}

	/** Starts the oscillator with the gate closed. Idempotent. */
	start(): void {
		if (this.osc) return;
		const osc = this.ctx.createOscillator();
		osc.type = 'sine';
		osc.frequency.value = this.frequencyHz;
		osc.connect(this.gain);
		osc.start();
		this.osc = osc;
	}

	/** Opens or closes the gate with a 5 ms ramp, at `atTime` (default: now). */
	gate(on: boolean, atTime?: number): void {
		const t = atTime ?? this.ctx.currentTime;
		const target = on ? this.volume : 0;
		this.gain.gain.cancelScheduledValues(t);
		this.gain.gain.setValueAtTime(this.gain.gain.value, t);
		this.gain.gain.linearRampToValueAtTime(target, t + RAMP_S);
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
		this.osc = undefined;
	}
}
