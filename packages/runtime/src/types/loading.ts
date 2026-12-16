/** Moment at which Replayable removes its startup screen. */
export type RuntimeLoadingDismissal = 'ready' | 'manual';

/** Resolved startup screen policy for the active playable variant. */
export interface RuntimeLoadingConfig {
  /** `ready` follows primary loading; `manual` waits for `playable.loading.dismiss()`. */
  readonly dismiss: RuntimeLoadingDismissal;
}

/** Controls the startup screen Replayable shows before the playable is visible. */
export interface PlayableLoading {
  /**
   * Fades out and removes the startup screen. Safe to call repeatedly, with either
   * dismissal policy, and when the host network owns the loading indicator.
   */
  dismiss(): void;
}
