import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';

import type { PlayableViteContext } from '#types/vite.js';

/** Largest logo embedded into every exported document. */
export const LOADING_LOGO_MAX_BYTES = 48 * 1024;

const LOGO_MEDIA_TYPES: Readonly<Record<string, string>> = {
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

/**
 * Reads the configured startup logo as a data URL for the playable document.
 *
 * The logo must be visible before any module or asset has loaded, so it is
 * embedded in the HTML rather than routed through the asset pipeline. Networks
 * that own the loading indicator never receive it.
 */
export async function loadLoadingLogo(
  context: Pick<PlayableViteContext, 'profile' | 'projectRoot' | 'variant'>,
): Promise<string | undefined> {
  const { logo } = context.variant.loading;

  if (logo === undefined || context.profile.loadingIndicator === 'host') {
    return undefined;
  }

  const mediaType = LOGO_MEDIA_TYPES[extname(logo).toLowerCase()];

  if (mediaType === undefined) {
    throw new Error(`Loading logo "${logo}" must be a PNG, JPEG, WebP or SVG image.`);
  }

  const file = resolve(context.projectRoot, logo);
  let bytes: Buffer;

  try {
    bytes = await readFile(file);
  } catch (error) {
    throw new Error(`Loading logo "${logo}" could not be read from ${file}.`, { cause: error });
  }

  if (bytes.length > LOADING_LOGO_MAX_BYTES) {
    throw new Error(
      `Loading logo "${logo}" is ${bytes.length} bytes; the limit is ${LOADING_LOGO_MAX_BYTES} because it is embedded in every export.`,
    );
  }

  return `data:${mediaType};base64,${bytes.toString('base64')}`;
}
