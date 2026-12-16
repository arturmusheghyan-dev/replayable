import type { PlayableLoading, RuntimeLoadingDismissal } from '#types/loading.js';

const FADE_DURATION_MS = 160;

/** The part of the indicator element this controller touches. */
export interface LoadingIndicatorElement {
  remove(): void;
  readonly style: Pick<CSSStyleDeclaration, 'opacity' | 'pointerEvents' | 'transition'>;
}

/** Startup screen controller shared by runtime readiness and playable code. */
export interface PlayableLoadingController {
  readonly loading: PlayableLoading;
  /** Applies the `ready` dismissal policy once primary assets have loaded. */
  handleReady(): void;
}

/**
 * Owns the lifetime of the framework loading indicator.
 *
 * With the `ready` policy the indicator leaves as soon as primary assets are
 * loaded. With `manual` it stays until the playable dismisses it, normally after
 * its first rendered frame, so no empty canvas is shown in between.
 */
export function createPlayableLoading(
  indicator: LoadingIndicatorElement | undefined,
  dismissal: RuntimeLoadingDismissal,
): PlayableLoadingController {
  let dismissed = false;

  return {
    loading: { dismiss },
    handleReady,
  };

  function handleReady(): void {
    if (dismissal === 'manual' || dismissed) {
      return;
    }

    dismissed = true;
    indicator?.remove();
  }

  function dismiss(): void {
    if (dismissed) {
      return;
    }

    dismissed = true;

    if (indicator === undefined) {
      return;
    }

    // Input reaches the playable immediately; only the visual fade is deferred.
    indicator.style.pointerEvents = 'none';
    indicator.style.transition = `opacity ${FADE_DURATION_MS}ms linear`;
    indicator.style.opacity = '0';
    setTimeout(() => {
      indicator.remove();
    }, FADE_DURATION_MS);
  }
}
