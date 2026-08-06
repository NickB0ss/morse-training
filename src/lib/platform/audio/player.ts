/**
 * Plays a whole `Timeline` scheduled ahead of time on the `AudioContext`
 * clock (ARCHITECTURE D-2) — never `setTimeout`, which is both imprecise and
 * throttled to 1 s in a background tab.
 */

import type { Timeline } from '../../morse/encode';
import { getAudioContext } from './context';

/** Ramp time for each tone's attack/decay (RNF-2.1). */
const RAMP_S = 0.005;
/** Room before the first tone so its attack ramp always has somewhere to start from. */
const LOOKAHEAD_S = 0.05;

const DEFAULT_FREQUENCY_HZ = 600;
const DEFAULT_VOLUME = 0.3;

export class TimelinePlayer {
	private osc: OscillatorNode | undefined;
	private gain: GainNode | undefined;
	private startTime = 0;
	private playing = false;

	/**
	 * Fetched lazily, not stored at construction time: `TimelinePlayer` can be
	 * instantiated during SSR (component script bodies run there too), and
	 * `AudioContext` does not exist outside a browser.
	 */
	private get ctx(): AudioContext {
		return getAudioContext();
	}

	get isPlaying(): boolean {
		return this.playing;
	}

	/** Position in the timeline, in ms. 0 when nothing is playing. */
	get positionMs(): number {
		if (!this.playing) return 0;
		return Math.max(0, (this.ctx.currentTime - this.startTime) * 1000);
	}

	/**
	 * Schedules the whole timeline at once and resolves when playback ends
	 * (or `stop()` cuts it short). Only the `on` events need scheduling: gain
	 * sits at 0 the rest of the time, which is exactly what silence is.
	 */
	play(timeline: Timeline, opts: { frequencyHz?: number; volume?: number } = {}): Promise<void> {
		this.stop();
		if (timeline.events.length === 0) return Promise.resolve();

		const frequencyHz = opts.frequencyHz ?? DEFAULT_FREQUENCY_HZ;
		const volume = opts.volume ?? DEFAULT_VOLUME;

		const osc = this.ctx.createOscillator();
		const gain = this.ctx.createGain();
		osc.type = 'sine';
		osc.frequency.value = frequencyHz;
		gain.gain.value = 0;
		osc.connect(gain);
		gain.connect(this.ctx.destination);

		const startTime = this.ctx.currentTime + LOOKAHEAD_S;
		for (const event of timeline.events) {
			if (!event.on) continue;
			const onAt = startTime + event.startMs / 1000;
			const offAt = onAt + event.durMs / 1000;
			const rampDownAt = Math.max(onAt + RAMP_S, offAt - RAMP_S);

			gain.gain.setValueAtTime(0, onAt);
			gain.gain.linearRampToValueAtTime(volume, onAt + RAMP_S);
			gain.gain.setValueAtTime(volume, rampDownAt);
			gain.gain.linearRampToValueAtTime(0, offAt);
		}

		const stopTime = startTime + timeline.totalMs / 1000;
		osc.start(startTime);
		osc.stop(stopTime);

		this.osc = osc;
		this.gain = gain;
		this.startTime = startTime;
		this.playing = true;

		return new Promise((resolve) => {
			const finish = () => {
				this.playing = false;
				resolve();
			};
			// `onended` covers a natural finish or an explicit `stop()`; the
			// timer is a safety net in case the browser never fires it.
			const timer = setTimeout(finish, timeline.totalMs + LOOKAHEAD_S * 1000 + 100);
			osc.onended = () => {
				clearTimeout(timer);
				finish();
			};
		});
	}

	stop(): void {
		if (this.osc) {
			this.osc.onended = null;
			try {
				this.osc.stop();
			} catch {
				// Already stopped or never started — nothing to do.
			}
			this.osc.disconnect();
		}
		this.gain?.disconnect();
		this.osc = undefined;
		this.gain = undefined;
		this.playing = false;
	}
}
