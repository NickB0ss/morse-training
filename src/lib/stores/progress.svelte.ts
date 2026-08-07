/**
 * Reactive Koch progress and session history (ARCHITECTURE camada 2).
 * Unlike `settings.svelte.ts`, the backing store is IndexedDB and async, so
 * state starts as the initial progress / empty history and is replaced once
 * `platform/storage/history` resolves — SSR and the first render see the
 * same defaults a brand-new user would.
 *
 * No business rule lives here: unlock checks, drill selection and scoring
 * are `morse/session`'s job. This holds state and delegates.
 */

import {
	activeChars,
	createInitialProgress,
	dominatedChars,
	nextDrillChar,
	recordAttempt,
	shouldUnlockNext,
	unlockNext,
	type KochProgress,
	type SessionResult
} from '../morse/session';
import {
	clearAll,
	exportAll,
	importAll,
	listSessions,
	loadProgress,
	saveProgress,
	saveSession
} from '../platform/storage/history';

class ProgressStore {
	#progress = $state<KochProgress>(createInitialProgress());
	#sessions = $state<SessionResult[]>([]);
	#ready = $state(false);

	constructor() {
		void this.#load();
	}

	async #load(): Promise<void> {
		try {
			const [progress, sessions] = await Promise.all([loadProgress(), listSessions()]);
			this.#progress = progress;
			this.#sessions = sessions;
		} catch {
			// SSR, or a browser without IndexedDB: stay on the in-memory defaults.
		} finally {
			this.#ready = true;
		}
	}

	get progress(): KochProgress {
		return this.#progress;
	}

	get sessions(): readonly SessionResult[] {
		return this.#sessions;
	}

	/** False until the initial IndexedDB read resolves (or fails). */
	get ready(): boolean {
		return this.#ready;
	}

	get activeChars(): string[] {
		return activeChars(this.#progress);
	}

	get dominatedChars(): string[] {
		return dominatedChars(this.#progress);
	}

	nextDrillChar(rng?: () => number): string {
		return nextDrillChar(this.#progress, rng);
	}

	/**
	 * Records one drill response and persists it. Returns whether this
	 * response made the current character eligible to unlock the next one
	 * (RF-2.5) — the caller decides when to actually offer/apply that.
	 */
	recordAttempt(expected: string, actual: string): boolean {
		this.#progress = recordAttempt(this.#progress, expected, actual);
		this.#persist();
		return shouldUnlockNext(this.#progress);
	}

	unlockNext(): void {
		this.#progress = unlockNext(this.#progress);
		this.#persist();
	}

	/**
	 * `#progress` is a Svelte 5 `$state` proxy, which IndexedDB's structured
	 * clone algorithm rejects outright ("could not be cloned"). `$state.snapshot`
	 * strips the proxy down to the plain object the store methods already
	 * built out of `morse/session`'s pure functions.
	 */
	#persist(): void {
		void saveProgress($state.snapshot(this.#progress));
	}

	async addSession(result: SessionResult): Promise<void> {
		this.#sessions = [...this.#sessions, result];
		// Same structured-clone hazard as #persist: a caller may hand us
		// attempts still backed by a `$state` array (e.g. /learn's live list).
		await saveSession($state.snapshot(result));
	}

	async exportData(): Promise<string> {
		return exportAll();
	}

	async importData(json: string): Promise<void> {
		await importAll(json);
		await this.#load();
	}

	async clearAll(): Promise<void> {
		await clearAll();
		this.#progress = createInitialProgress();
		this.#sessions = [];
	}
}

export const progressStore = new ProgressStore();
