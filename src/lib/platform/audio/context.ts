/**
 * The one `AudioContext` for the whole app (ARCHITECTURE §2, camada 1).
 *
 * Browsers suspend a freshly created context until a user gesture resumes
 * it (autoplay policy) — `resumeAudio` must be called from inside a click or
 * key handler, never on page load.
 */

let ctx: AudioContext | undefined;

/** The singleton context, created lazily on first use. */
export function getAudioContext(): AudioContext {
	if (!ctx) {
		ctx = new AudioContext({ latencyHint: 'interactive' });
	}
	return ctx;
}

/** Resumes the context. Call this from a user gesture (RNF-2.4). */
export async function resumeAudio(): Promise<void> {
	const c = getAudioContext();
	if (c.state !== 'running') await c.resume();
}

export function isAudioReady(): boolean {
	return ctx !== undefined && ctx.state === 'running';
}
