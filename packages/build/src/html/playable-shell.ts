import type { PlayableVariant } from '@replayablejs/config';
import {
  REPLAYABLE_CONTAINER_ID,
  REPLAYABLE_LOADING_INDICATOR_ID,
  REPLAYABLE_ROOT_ID,
} from '@replayablejs/runtime/shell';
import { h } from 'hastscript';

import type { LoadingIndicatorOwner } from '#types/network.js';

import loadingIndicatorStyles from './loading-indicator.scss?inline';
import playableShellStyles from './playable-shell.scss?inline';

/** Startup screen content resolved for one rendered document. */
export interface PlayableShellLoading {
  /** `manual` renders an opaque screen that waits for the playable. */
  readonly dismiss: PlayableVariant['loading']['dismiss'];
  /** Embedded logo image, when the project configures one. */
  readonly logo?: string | undefined;
  readonly owner: LoadingIndicatorOwner;
}

/** Returns only the framework styles required by the active loading owner. */
export function resolvePlayableShellStyles(loadingIndicator: LoadingIndicatorOwner): string {
  if (loadingIndicator === 'host') {
    return playableShellStyles;
  }

  return `${playableShellStyles}${loadingIndicatorStyles}`;
}

/** Renders the framework mount points shared by DOM and canvas playables. */
export function renderPlayableShell(loading: PlayableShellLoading): ReturnType<typeof h> {
  const children = [h('div', { id: REPLAYABLE_CONTAINER_ID })];

  if (loading.owner === 'replayable') {
    children.unshift(
      h(
        'div',
        {
          id: REPLAYABLE_LOADING_INDICATOR_ID,
          role: 'status',
          ariaLabel: 'Loading',
          ...(loading.dismiss === 'manual' ? { 'data-dismiss': 'manual' } : {}),
        },
        loading.logo === undefined
          ? []
          : [h('img', { alt: '', draggable: 'false', src: loading.logo })],
      ),
    );
  }

  return h('div', { id: REPLAYABLE_ROOT_ID }, children);
}
