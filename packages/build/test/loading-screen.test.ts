import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createVariants, defineConfig, type PlayableVariant } from '@replayablejs/config';
import { toHtml } from 'hast-util-to-html';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LOADING_LOGO_MAX_BYTES, loadLoadingLogo } from '../src/html/load-loading-logo.js';
import { renderPlayableShell } from '../src/html/playable-shell.js';
import { resolvePlayableProfile } from '../src/networks/network-profiles.js';

vi.mock('../src/html/loading-indicator.scss?inline', () => ({ default: '' }));
vi.mock('../src/html/playable-shell.scss?inline', () => ({ default: '' }));

function createVariant(
  loading: { logo?: string; dismiss?: 'ready' | 'manual' } | undefined,
  network: 'preview' | 'mintegral' = 'preview',
): PlayableVariant {
  const config = defineConfig({
    name: 'loading-test',
    assets: {
      sourceDir: 'assets',
      outDir: 'generated/resources',
      assets: {},
      emit: { assets: 'generated/assets.ts' },
    },
    ...(loading === undefined ? {} : { loading }),
    localization: { fallback: 'en', languages: ['en'] },
    networks: { [network]: {} },
    screen: {
      orientations: {
        portrait: { enabled: true, width: 700, height: 1400, ratio: { min: 0.46, max: 0.76 } },
        landscape: { enabled: true, width: 1400, height: 700, ratio: { min: 1.32, max: 2.18 } },
      },
      resolution: {
        pixelRatio: { min: 1, max: 2 },
        renderScale: { minimal: 0.55, reduced: 0.65, balanced: 0.85, full: 1 },
      },
    },
    store: {
      androidUrl: 'https://play.google.com/store/apps/details?id=com.example.game',
      iosUrl: 'https://apps.apple.com/app/id123456789',
    },
  });

  return createVariants(config)[0]!;
}

describe('loading logo', () => {
  let project: string;

  beforeEach(async () => {
    project = await mkdtemp(join(tmpdir(), 'replayable-loading-'));
  });

  afterEach(async () => {
    await rm(project, { recursive: true, force: true });
  });

  function load(variant: PlayableVariant): Promise<string | undefined> {
    return loadLoadingLogo({
      profile: resolvePlayableProfile(variant),
      projectRoot: project,
      variant,
    });
  }

  it('returns nothing when no logo is configured', async () => {
    await expect(load(createVariant(undefined))).resolves.toBeUndefined();
  });

  it('embeds a project-relative logo as a data URL', async () => {
    await writeFile(join(project, 'logo.png'), Buffer.from([1, 2, 3]));

    await expect(load(createVariant({ logo: 'logo.png' }))).resolves.toBe(
      'data:image/png;base64,AQID',
    );
  });

  it('skips the logo when the host network owns the loading indicator', async () => {
    await expect(
      load(createVariant({ logo: 'missing.png' }, 'mintegral')),
    ).resolves.toBeUndefined();
  });

  it('rejects missing, unsupported and oversized logos', async () => {
    await writeFile(join(project, 'logo.gif'), Buffer.from([1]));
    await writeFile(join(project, 'large.webp'), Buffer.alloc(LOADING_LOGO_MAX_BYTES + 1));

    await expect(load(createVariant({ logo: 'missing.png' }))).rejects.toThrow('could not be read');
    await expect(load(createVariant({ logo: 'logo.gif' }))).rejects.toThrow(
      'must be a PNG, JPEG, WebP or SVG image',
    );
    await expect(load(createVariant({ logo: 'large.webp' }))).rejects.toThrow('the limit is');
  });
});

describe('loading screen markup', () => {
  it('keeps the original indicator by default', () => {
    expect(toHtml(renderPlayableShell({ dismiss: 'ready', owner: 'replayable' }))).toBe(
      '<div id="replayable-root"><div id="replayable-loading-indicator" role="status" aria-label="Loading"></div><div id="replayable-container"></div></div>',
    );
  });

  it('renders the logo and marks a manually dismissed screen', () => {
    const html = toHtml(
      renderPlayableShell({
        dismiss: 'manual',
        logo: 'data:image/png;base64,AQID',
        owner: 'replayable',
      }),
    );

    expect(html).toContain('data-dismiss="manual"');
    expect(html).toContain('<img alt="" draggable="false" src="data:image/png;base64,AQID">');
  });

  it('renders no indicator for a host-owned loading state', () => {
    expect(
      toHtml(
        renderPlayableShell({
          dismiss: 'manual',
          logo: 'data:image/png;base64,AQID',
          owner: 'host',
        }),
      ),
    ).toBe('<div id="replayable-root"><div id="replayable-container"></div></div>');
  });
});
