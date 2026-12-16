import { describe, expect, expectTypeOf, it } from 'vitest';

import {
  createVariants,
  defineConfig,
  replayableConfigSchema,
  type PlayableVariant,
  type ReplayableConfig,
  type ReplayableConfigInput,
} from '../src/index.js';

const assets = {
  sourceDir: 'assets',
  outDir: 'src/assets/resources',
  assets: {},
  emit: { assets: 'src/assets/assets.ts' },
};
const store = {
  androidUrl: 'https://play.google.com/store/apps/details?id=com.example.game',
  iosUrl: 'https://apps.apple.com/app/id123456789',
};
const screen = {
  orientations: {
    portrait: {
      enabled: true,
      width: 700,
      height: 1400,
      ratio: { min: 0.46, max: 0.76 },
    },
    landscape: {
      enabled: true,
      width: 1400,
      height: 700,
      ratio: { min: 0.46, max: 0.76 },
    },
  },
  resolution: {
    pixelRatio: { min: 1, max: 2 },
    renderScale: { minimal: 0.55, reduced: 0.65, balanced: 0.85, full: 1 },
  },
};

describe('Replayable config', () => {
  it('routes analytics per network and compiles unconfigured networks out', () => {
    const config = defineConfig({
      analytics: {
        buildId: 'TEST_BUILD',
        releaseVersion: '0.0.1',
        destinations: {
          pilot: {
            type: 'posthog',
            endpoint: 'https://us.i.posthog.com/i/v0/e/',
            projectToken: 'phc_test',
          },
        },
        routes: { preview: 'pilot', unity: 'pilot' },
        events: { target_tapped: { integer: { min: 1, max: 3 } } },
      },
      assets,
      localization: { fallback: 'en', languages: ['en'] },
      name: 'analytics',
      params: {
        tuning: {
          type: 'object',
          label: 'Tuning',
          parameters: {
            enabled: { type: 'boolean', label: 'Enabled', default: true },
            text: { type: 'text', label: 'Text', default: 'default' },
            amount: { type: 'number', label: 'Amount', default: 2 },
          },
        },
      },
      versions: { default: { params: { tuning: { enabled: false, text: '', amount: 0 } } } },
      networks: { google: {}, preview: {}, unity: {} },
      screen,
      store,
    });
    const variants = Object.fromEntries(
      createVariants(config).map((variant) => [variant.network, variant]),
    );

    expect(variants.preview?.analytics).toMatchObject({
      buildId: 'TEST_BUILD',
      releaseVersion: '0.0.1',
    });
    expect(variants.unity?.analytics).toMatchObject({
      buildId: 'TEST_BUILD',
      releaseVersion: '0.0.1',
    });
    expect(variants.google?.analytics).toBe(false);
    expect(variants.preview?.params).toEqual({ tuning: { enabled: false, text: '', amount: 0 } });
  });

  it('accepts optional release metadata without deriving it from the build ID', () => {
    const project = {
      assets,
      screen,
      store,
      name: 'analytics-release',
      localization: { fallback: 'en', languages: ['en'] },
    };
    const legacy = defineConfig({
      ...project,
      analytics: { buildId: 'legacy@2.3.4', logging: true },
    });
    expect(legacy.analytics).not.toHaveProperty('releaseVersion');
    expect(createVariants(legacy)[0]!.analytics).not.toHaveProperty('releaseVersion');
    for (const releaseVersion of ['', '   ', 1, null, false]) {
      expect(
        replayableConfigSchema.safeParse({
          ...project,
          analytics: { buildId: 'stable', releaseVersion, logging: true },
        }).success,
      ).toBe(false);
    }
  });

  it('keeps sending enabled and logging disabled by default', () => {
    const config = defineConfig({
      assets,
      screen,
      store,
      name: 'analytics-defaults',
      localization: { fallback: 'en', languages: ['en'] },
      analytics: { buildId: 'TEST', destinations: {} },
    });
    expect(config.analytics).toMatchObject({ logging: false, sending: true });
  });

  it.each([false, true])('resolves logging independently of sending: logging=%s', (logging) => {
    for (const sending of [false, true]) {
      const config = defineConfig({
        assets,
        screen,
        store,
        name: 'analytics-switches',
        localization: { fallback: 'en', languages: ['en'] },
        networks: { preview: {} },
        analytics: {
          buildId: 'TEST',
          logging,
          sending,
          destinations: {
            pilot: {
              type: 'posthog',
              endpoint: 'https://example.invalid/events',
              projectToken: 'phc_test',
            },
          },
          routes: { preview: 'pilot' },
        },
      });
      const analytics = createVariants(config)[0]!.analytics;
      const expected =
        !logging && !sending
          ? false
          : {
              buildId: 'TEST',
              logging,
              events: {},
              destination: sending
                ? {
                    type: 'posthog',
                    endpoint: 'https://example.invalid/events',
                    projectToken: 'phc_test',
                  }
                : false,
            };
      expect(analytics).toEqual(expected);
      expect(JSON.stringify(analytics).includes('phc_test')).toBe(sending);
    }
  });

  it('supports log-only preview while preserving other routed delivery networks', () => {
    const config = defineConfig({
      assets,
      screen,
      store,
      name: 'analytics-per-network',
      localization: { fallback: 'en', languages: ['en'] },
      networks: { preview: {}, unity: {}, meta: {} },
      analytics: {
        buildId: 'TEST',
        releaseVersion: '0.0.2',
        logging: { preview: true },
        sending: { preview: false },
        destinations: {
          pilot: {
            type: 'posthog',
            endpoint: 'https://example.invalid/events',
            projectToken: 'phc_test',
          },
        },
        routes: { preview: 'pilot', unity: 'pilot', meta: false },
      },
    });
    const variants = Object.fromEntries(
      createVariants(config).map((v) => [v.network, v.analytics]),
    );
    expect(variants.preview).toMatchObject({
      logging: true,
      destination: false,
      releaseVersion: '0.0.2',
    });
    expect(variants.unity).toMatchObject({
      releaseVersion: '0.0.2',
      logging: false,
      destination: { projectToken: 'phc_test' },
    });
    expect(variants.meta).toBe(false);
  });

  it('allows logging without a destination and keeps the master off switch', () => {
    const project = {
      assets,
      screen,
      store,
      name: 'analytics-local',
      localization: { fallback: 'en', languages: ['en'] },
    };
    const config = defineConfig({
      ...project,
      analytics: { buildId: 'TEST', logging: true, sending: false },
    });
    expect(createVariants(config)[0]!.analytics).toMatchObject({
      logging: true,
      destination: false,
    });
    expect(createVariants(defineConfig({ ...project, analytics: false }))[0]!.analytics).toBe(
      false,
    );
    for (const options of [
      { logging: 'true' },
      { sending: 'false' },
      { logging: { typo: true } },
      { sending: { preview: 0 } },
    ]) {
      expect(
        replayableConfigSchema.safeParse({ ...project, analytics: { buildId: 'TEST', ...options } })
          .success,
      ).toBe(false);
    }
  });

  it('rejects unknown analytics destinations and reserved event names', () => {
    const project = {
      assets,
      localization: { fallback: 'en', languages: ['en'] },
      name: 'analytics-invalid',
      screen,
      store,
    };

    expect(() =>
      defineConfig({
        ...project,
        analytics: { buildId: 'TEST', destinations: {}, routes: { preview: 'missing' } },
      }),
    ).toThrow(/Unknown analytics destination/u);
    expect(() =>
      defineConfig({
        ...project,
        analytics: {
          buildId: 'TEST',
          destinations: {},
          events: { replayable_started: {} },
        },
      }),
    ).toThrow(/reserved/u);
  });

  it('defaults the endcard trigger off and accepts only boolean preferences', () => {
    const input = {
      assets,
      screen,
      store,
      name: 'trigger',
      localization: { fallback: 'en', languages: ['en'] },
    };
    expect(defineConfig(input).devtools.endCardTrigger).toBe(false);
    expect(
      defineConfig({ ...input, devtools: { endCardTrigger: true } }).devtools.endCardTrigger,
    ).toBe(true);
    expect(
      replayableConfigSchema.safeParse({ ...input, devtools: { endCardTrigger: 'yes' } }).success,
    ).toBe(false);
  });
  it('carries authored control preferences into every variant for profile resolution', () => {
    const controls = { persistentCta: false };
    const config = defineConfig({
      assets,
      screen,
      store,
      controls,
      name: 'controls',
      localization: { fallback: 'en', languages: ['en'] },
      networks: { preview: {}, liftoff: {}, meta: {} },
    });
    for (const variant of createVariants(config)) {
      expect(variant.controls).toEqual(controls);
    }
  });

  it('validates authored input and applies project defaults', () => {
    const input = {
      assets,
      localization: { fallback: 'en', languages: ['en', 'hy'] },
      name: '  basic-playable  ',
      screen,
      store,
    } satisfies ReplayableConfigInput;
    const config = defineConfig(input);

    expectTypeOf(config).toEqualTypeOf<ReplayableConfig>();
    expect(config).toMatchObject({
      audio: true,
      backgroundColor: '#000000',
      build: { outDir: 'dist' },
      completion: {},
      devtools: { stats: false },
      entry: 'src/main.ts',
      loading: { dismiss: 'ready' },
      localization: { fallback: 'en', languages: ['en', 'hy'] },
      name: 'basic-playable',
      networks: { preview: {} },
      params: {},
      versions: { default: {} },
    });
    expect(config.assets.exclude).toEqual([]);
  });

  it.each([
    [undefined, false],
    [{}, false],
    [{ stats: false }, false],
    [{ stats: true }, { display: 'expanded', fps: true, frameInterval: true, jsHeap: true }],
    [{ stats: {} }, { display: 'expanded', fps: true, frameInterval: true, jsHeap: true }],
    [
      { stats: { fps: false } },
      { display: 'expanded', fps: false, frameInterval: true, jsHeap: true },
    ],
    [
      { stats: { display: 'expanded' } },
      { display: 'expanded', fps: true, frameInterval: true, jsHeap: true },
    ],
    [
      { stats: { display: 'compact', jsHeap: false } },
      { display: 'compact', fps: true, frameInterval: true, jsHeap: false },
    ],
    [
      { stats: { fps: false, frameInterval: false, jsHeap: false } },
      { display: 'expanded', fps: false, frameInterval: false, jsHeap: false },
    ],
  ] as const)('normalizes development stats %j', (devtools, expected) => {
    const config = replayableConfigSchema.parse({
      assets,
      devtools,
      localization: { fallback: 'en', languages: ['en'] },
      name: 'stats',
      networks: { preview: {}, meta: {} },
      versions: { default: {}, alternative: {} },
      screen,
      store,
    });

    expect(config.devtools.stats).toEqual(
      expected === false
        ? false
        : {
            drawCalls: true,
            textureBinds: true,
            programUses: true,
            ...expected,
          },
    );
    for (const variant of createVariants(config)) {
      expect(variant.devtools).toEqual(config.devtools);
    }
  });

  it.each([
    { stats: { unknown: true } },
    { stats: { display: 'stacked' } },
    { stats: { display: true } },
    { stats: { display: null } },
    { unknown: true },
    { stats: 'true' },
    { stats: null },
    { stats: { fps: 1 } },
    { stats: { frameInterval: 'false' } },
    { stats: { jsHeap: null } },
    { stats: { drawCalls: 1 } },
    { stats: { textureBinds: 'true' } },
    { stats: { programUses: null } },
  ])('rejects invalid development stats %j', (devtools) => {
    expect(
      replayableConfigSchema.safeParse({
        assets,
        devtools,
        localization: { fallback: 'en', languages: ['en'] },
        name: 'stats',
        screen,
        store,
      }).success,
    ).toBe(false);
  });

  it.each(['networks', 'versions'])('rejects devtools overrides in %s', (dimension) => {
    expect(
      replayableConfigSchema.safeParse({
        assets,
        [dimension]: { preview: { devtools: { stats: true } } },
        localization: { fallback: 'en', languages: ['en'] },
        name: 'stats',
        screen,
        store,
      }).success,
    ).toBe(false);
  });

  it('validates project and variant completion timer configuration', () => {
    const project = {
      assets,
      completion: { duration: 30, inactivity: 15 },
      localization: { fallback: 'en', languages: ['en'] },
      name: 'completion-policy',
      networks: {
        applovin: { completion: { duration: false } },
        preview: {},
      },
      screen,
      store,
      versions: {
        default: {},
        short: { completion: { duration: 15, inactivity: false } },
      },
    } satisfies ReplayableConfigInput;

    expect(defineConfig(project).completion).toEqual({ duration: 30, inactivity: 15 });
    expect(replayableConfigSchema.safeParse(project).success).toBe(true);

    expect(
      createVariants(defineConfig(project)).map(({ completion, id }) => ({ completion, id })),
    ).toEqual([
      {
        completion: { duration: 30, inactivity: 15 },
        id: 'default/preview/en',
      },
      {
        completion: { inactivity: 15 },
        id: 'default/applovin/en',
      },
      {
        completion: { duration: 15 },
        id: 'short/preview/en',
      },
      {
        completion: {},
        id: 'short/applovin/en',
      },
    ]);

    expect(
      replayableConfigSchema.safeParse({
        ...project,
        completion: { duration: 0 },
      }).success,
    ).toBe(false);
    expect(
      replayableConfigSchema.safeParse({
        ...project,
        networks: { applovin: { completion: { inactivity: true } } },
      }).success,
    ).toBe(false);
  });

  it('creates every version, network, and language combination', () => {
    const variants = createVariants(
      defineConfig({
        assets: {
          ...assets,
          exclude: ['sprites/debug/**'],
        },
        backgroundColor: '#123456',
        entry: 'src/default.ts',
        loading: { logo: ' assets/logo.png ', dismiss: 'manual' },
        localization: { fallback: 'en', languages: ['en', 'hy'] },
        name: 'renovation',
        networks: {
          meta: {
            assets: { exclude: ['sounds/music/**'] },
            params: { difficulty: 2 },
          },
          preview: {},
        },
        params: {
          difficulty: {
            type: 'range',
            default: 1,
            label: 'Gameplay difficulty.',
            min: 1,
            max: 3,
            step: 1,
          },
          theme: {
            type: 'select',
            default: 'default',
            label: 'Visual theme.',
            options: [
              { name: 'Default', value: 'default' },
              { name: 'Christmas', value: 'christmas' },
            ],
          },
        },
        screen,
        store,
        versions: {
          christmas: {
            assets: { exclude: ['sprites/summer/**'] },
            params: { theme: 'christmas' },
          },
          default: {},
        },
      }),
    );

    expect(variants).toHaveLength(8);
    expect(new Set(variants.map(({ id }) => id))).toEqual(
      new Set([
        'christmas/meta/en',
        'christmas/meta/hy',
        'christmas/preview/en',
        'christmas/preview/hy',
        'default/meta/en',
        'default/meta/hy',
        'default/preview/en',
        'default/preview/hy',
      ]),
    );

    const christmasMeta = variants.find(({ id }) => id === 'christmas/meta/en');

    expect(christmasMeta).toMatchObject({
      backgroundColor: '#123456',
      entry: 'src/default.ts',
      id: 'christmas/meta/en',
      loading: { logo: 'assets/logo.png', dismiss: 'manual' },
      localization: { fallback: 'en', language: 'en' },
      network: 'meta',
      params: { difficulty: 2, theme: 'christmas' },
      projectName: 'renovation',
      store: {
        androidUrl: 'https://play.google.com/store/apps/details?id=com.example.game',
        iosUrl: 'https://apps.apple.com/app/id123456789',
      },
      version: 'christmas',
    });
    expect(christmasMeta?.assets.exclude).toEqual([
      'sprites/debug/**',
      'sounds/music/**',
      'sprites/summer/**',
    ]);
    expectTypeOf(christmasMeta).toEqualTypeOf<PlayableVariant | undefined>();
  });

  it('resolves project, network, and version audio capability monotonically', () => {
    const createProject = () => ({
      assets,
      localization: { fallback: 'en', languages: ['en'] },
      name: 'audio-capability',
      networks: {
        google: { audio: false as const },
        preview: {},
      },
      screen,
      store,
      versions: {
        default: {},
        silent: { audio: false as const },
      },
    });
    const variants = createVariants(defineConfig(createProject()));

    expect(
      variants.map(({ assets: variantAssets, audio, id }) => ({
        audio,
        id,
        soundExclusions: variantAssets.exclude.filter((pattern) => pattern === 'sounds/**'),
      })),
    ).toEqual([
      { audio: true, id: 'default/preview/en', soundExclusions: [] },
      { audio: false, id: 'default/google/en', soundExclusions: ['sounds/**'] },
      { audio: false, id: 'silent/preview/en', soundExclusions: ['sounds/**'] },
      { audio: false, id: 'silent/google/en', soundExclusions: ['sounds/**'] },
    ]);

    const projectDisabled = createVariants(defineConfig({ ...createProject(), audio: false }));

    expect(projectDisabled.every(({ audio }) => !audio)).toBe(true);
    expect(
      projectDisabled.every(
        ({ assets: variantAssets }) =>
          variantAssets.exclude.filter((pattern) => pattern === 'sounds/**').length === 1,
      ),
    ).toBe(true);

    const authoredExclusion = createVariants(
      defineConfig({
        ...createProject(),
        assets: { ...assets, exclude: ['sounds/**'] },
      }),
    );

    expect(
      authoredExclusion.every(
        ({ assets: variantAssets }) =>
          variantAssets.exclude.filter((pattern) => pattern === 'sounds/**').length === 1,
      ),
    ).toBe(true);
  });

  it('does not allow variant overrides to re-enable audio', () => {
    const project = {
      assets,
      localization: { fallback: 'en', languages: ['en'] },
      name: 'audio-override',
      screen,
      store,
    };

    expect(
      replayableConfigSchema.safeParse({
        ...project,
        networks: { google: { audio: true } },
      }).success,
    ).toBe(false);
    expect(
      replayableConfigSchema.safeParse({
        ...project,
        versions: { default: { audio: true } },
      }).success,
    ).toBe(false);
  });

  it('rejects invalid dimensions, localization, and unknown fields', () => {
    expect(
      replayableConfigSchema.safeParse({
        assets,
        backgroundColor: 'purple',
        localization: { fallback: 'en', languages: ['en'] },
        name: 'invalid-background',
        screen,
        store,
      }).success,
    ).toBe(false);
    expect(
      replayableConfigSchema.safeParse({
        assets,
        loading: { dismiss: 'first-frame' },
        localization: { fallback: 'en', languages: ['en'] },
        name: 'invalid-loading',
        screen,
        store,
      }).success,
    ).toBe(false);
    expect(
      replayableConfigSchema.safeParse({
        assets,
        localization: { fallback: 'en', languages: ['hy'] },
        name: 'missing-fallback',
        screen,
        store,
      }).success,
    ).toBe(false);
    expect(
      replayableConfigSchema.safeParse({
        assets,
        localization: { fallback: 'en', languages: ['en'] },
        name: 'missing-version',
        screen,
        store,
        versions: {},
      }).success,
    ).toBe(false);
    expect(
      replayableConfigSchema.safeParse({
        assets,
        language: 'en',
        localization: { fallback: 'en', languages: ['en'] },
        name: 'unknown-field',
        screen,
        store,
      }).success,
    ).toBe(false);
  });

  it('requires a complete, strict, positive, and ordered render-scale policy', () => {
    const project = {
      assets,
      localization: { fallback: 'en', languages: ['en'] },
      name: 'render-scale-policy',
      screen,
      store,
    };
    const parseRenderScale = (renderScale: unknown) =>
      replayableConfigSchema.safeParse({
        ...project,
        screen: {
          ...screen,
          resolution: { ...screen.resolution, renderScale },
        },
      });

    expect(parseRenderScale(screen.resolution.renderScale).success).toBe(true);
    expect(parseRenderScale({ minimal: 0.55, reduced: 0.65, balanced: 0.85 }).success).toBe(false);
    expect(parseRenderScale({ ...screen.resolution.renderScale, cinematic: 1 }).success).toBe(
      false,
    );
    expect(parseRenderScale({ ...screen.resolution.renderScale, minimal: 0 }).success).toBe(false);
    expect(parseRenderScale({ ...screen.resolution.renderScale, full: 1.01 }).success).toBe(false);
    expect(parseRenderScale({ ...screen.resolution.renderScale, reduced: 0.5 }).success).toBe(
      false,
    );
  });

  it('rejects the obsolete flat screen resolution properties', () => {
    const { resolution: _resolution, ...screenWithoutResolution } = screen;

    expect(
      replayableConfigSchema.safeParse({
        assets,
        localization: { fallback: 'en', languages: ['en'] },
        name: 'obsolete-screen-resolution',
        screen: {
          ...screenWithoutResolution,
          gpuTierScales: { 0: 0.55, 1: 0.65, 2: 0.85, 3: 1 },
          pixelRatio: { max: 2, min: 1 },
        },
        store,
      }).success,
    ).toBe(false);
  });

  it('requires deterministic parameter values', () => {
    const project = {
      assets,
      localization: { fallback: 'en', languages: ['en'] },
      name: 'deterministic-params',
      screen,
      store,
    };

    expect(
      replayableConfigSchema.safeParse({
        ...project,
        params: {
          intensity: {
            type: 'range',
            default: 0.5,
            label: 'Effect intensity.',
            min: 0,
            max: 1,
            step: 0.25,
          },
        },
      }).success,
    ).toBe(true);
    expect(
      replayableConfigSchema.safeParse({
        ...project,
        params: {
          intensity: {
            type: 'range',
            default: 0.3,
            label: 'Effect intensity.',
            min: 0,
            max: 1,
            step: 0.25,
          },
        },
      }).success,
    ).toBe(false);
    expect(
      replayableConfigSchema.safeParse({
        ...project,
        params: {
          theme: {
            type: 'select',
            default: 'default',
            label: 'Visual theme.',
          },
        },
      }).success,
    ).toBe(false);
    expect(
      replayableConfigSchema.safeParse({
        ...project,
        params: {
          snowEnabled: {
            type: 'boolean',
            default: true,
            label: 'Whether snow is displayed.',
            when: { param: 'theme', equals: 'summer' },
          },
          theme: {
            type: 'select',
            default: 'default',
            label: 'Visual theme.',
            options: [
              { name: 'Default', value: 'default' },
              { name: 'Winter', value: 'winter' },
            ],
          },
        },
      }).success,
    ).toBe(false);
  });
});

describe('variant bundle assignments', () => {
  const base = {
    assets: {
      ...assets,
      exclude: ['sprites/debug/**'],
      bundles: { secondary: { include: ['sounds/**'], exclude: ['sounds/start.*'] } },
    },
    screen,
    store,
    name: 'bundles',
    localization: { fallback: 'en', languages: ['en'] },
  };

  it('inherits project bundles when an override only excludes assets', () => {
    const config = defineConfig({
      ...base,
      versions: { tutorial: { assets: { exclude: ['sprites/unused.*'] } } },
    });
    const [variant] = createVariants(config);
    expect(variant?.assets.bundles).toEqual(base.assets.bundles);
    expect(variant?.assets.exclude).toEqual(['sprites/debug/**', 'sprites/unused.*']);
  });

  it('replaces the complete selection with the network selection last', () => {
    const networkBundles = { secondary: { include: ['sprites/**'] } };
    const versionBundles = { secondary: { include: ['sounds/later.*'] } };
    const config = defineConfig({
      ...base,
      networks: { preview: { assets: { bundles: networkBundles } } },
      versions: {
        inherited: {},
        tutorial: { assets: { bundles: versionBundles } },
        free: { assets: { bundles: {} } },
      },
    });
    const variants = createVariants(config);
    expect(variants.map((variant) => variant.assets.bundles)).toEqual([
      networkBundles,
      networkBundles,
      networkBundles,
    ]);
    expect(config.assets.bundles).toEqual(base.assets.bundles);
  });

  it('allows a network to clear secondary even when a version selects it', () => {
    const config = defineConfig({
      ...base,
      networks: { preview: { assets: { bundles: {} } } },
      versions: { free: {}, tutorial: { assets: { bundles: base.assets.bundles } } },
    });
    expect(createVariants(config).map((variant) => variant.assets.bundles)).toEqual([{}, {}]);
  });

  it('rejects invalid selections in either override dimension', () => {
    for (const dimension of ['versions', 'networks']) {
      expect(() =>
        defineConfig({
          ...base,
          [dimension]: { preview: { assets: { bundles: { secondary: { include: [] } } } } },
        }),
      ).toThrow(/include/);
    }
  });
});

describe('network override precedence', () => {
  it('resolves grouped leaves independently and isolates objects between variants', () => {
    const config = defineConfig({
      assets,
      screen,
      store,
      name: 'grouped-params',
      localization: { fallback: 'en', languages: ['en', 'fr'] },
      params: {
        enabled: { type: 'boolean', label: 'Enabled', default: false },
        tutorial: {
          type: 'object',
          label: 'Tutorial',
          when: { param: 'enabled', equals: true },
          parameters: {
            visible: { type: 'boolean', label: 'Visible', default: true },
            delay: { type: 'range', label: 'Delay', default: 4, min: 0, max: 10, step: 1 },
            text: { type: 'text', label: 'Text', default: 'Hello' },
            color: { type: 'color', label: 'Color', default: '#AaBbCc' },
            mode: {
              type: 'select',
              label: 'Mode',
              default: ' one ',
              options: [{ name: 'One', value: ' one ' }],
            },
            speed: { type: 'number', label: 'Speed', default: -1.5 },
          },
        },
      },
      versions: {
        default: {},
        edited: { params: { tutorial: { delay: 6, text: 'Changed' } } },
      },
      networks: {
        preview: { params: { tutorial: {} } },
        unity: { params: { tutorial: { delay: 0, visible: false, text: '' } } },
      },
    });
    const before = structuredClone(config);
    const variants = createVariants(config);
    const values = Object.fromEntries(variants.map(({ id, params }) => [id, params]));
    const defaults = {
      visible: true,
      delay: 4,
      text: 'Hello',
      color: '#AaBbCc',
      mode: ' one ',
      speed: -1.5,
    };
    expect(values['default/preview/en']).toEqual({ enabled: false, tutorial: defaults });
    expect(values['edited/preview/en']).toEqual({
      enabled: false,
      tutorial: { ...defaults, delay: 6, text: 'Changed' },
    });
    expect(values['edited/unity/en']).toEqual({
      enabled: false,
      tutorial: { ...defaults, visible: false, delay: 0, text: '' },
    });
    expect(values['edited/unity/fr']).toEqual(values['edited/unity/en']);
    expect(values['edited/unity/fr']?.tutorial).not.toBe(values['edited/unity/en']?.tutorial);
    expect(config).toEqual(before);
    const originalGroup = values['default/preview/en']?.tutorial;
    expect(Reflect.set(Object(originalGroup), 'text', 'Mutated')).toBe(true);
    expect(values['default/preview/fr']?.tutorial).toEqual(defaults);
    expect(config).toEqual(before);
  });

  it('resolves conflicts per parameter and completion timer while inheriting omitted values', () => {
    const config = defineConfig({
      assets,
      screen,
      store,
      name: 'precedence',
      localization: { fallback: 'en', languages: ['en'] },
      completion: { duration: 60, inactivity: 20 },
      params: {
        difficulty: {
          type: 'range',
          default: 1,
          label: 'Difficulty.',
          min: 1,
          max: 3,
          step: 1,
        },
        theme: {
          type: 'select',
          default: 'base',
          label: 'Theme.',
          options: [
            { name: 'Base', value: 'base' },
            { name: 'Custom', value: 'custom' },
          ],
        },
      },
      versions: {
        custom: {
          params: { difficulty: 2, theme: 'custom' },
          completion: { duration: 45, inactivity: false },
        },
      },
      networks: {
        preview: {},
        unity: { params: { difficulty: 3 }, completion: { duration: false, inactivity: 10 } },
      },
    });
    const variants = createVariants(config);
    expect(variants.find(({ network }) => network === 'preview')).toMatchObject({
      params: { difficulty: 2, theme: 'custom' },
      completion: { duration: 45 },
    });
    expect(
      variants.find(({ network }) => network === 'preview')?.completion.inactivity,
    ).toBeUndefined();
    expect(variants.find(({ network }) => network === 'unity')).toMatchObject({
      params: { difficulty: 3, theme: 'custom' },
      completion: { inactivity: 10 },
    });
    expect(
      variants.find(({ network }) => network === 'unity')?.completion.duration,
    ).toBeUndefined();
  });
});

it('defaults export naming and accepts a custom template', () => {
  const input = {
    assets,
    screen,
    store,
    name: 'City Builder',
    localization: { fallback: 'en', languages: ['en'] },
  };
  expect(defineConfig(input).export.filename).toBe('{exportName}_{version}_{language}');
  expect(
    defineConfig({ ...input, export: { filename: '{name}_{language}_{network}_{version}' } }).export
      .filename,
  ).toBe('{name}_{language}_{network}_{version}');
});

it.each([
  '',
  '../{name}',
  'folder\\{name}',
  '{unknown}',
  '{name',
  '{network}.zip',
  '{network}.html',
])('rejects invalid export template %s', (filename) => {
  expect(() =>
    defineConfig({
      assets,
      screen,
      store,
      name: 'City',
      localization: { fallback: 'en', languages: ['en'] },
      export: { filename },
    }),
  ).toThrow(/export/u);
});

it('resolves the new delivery networks independently across versions and languages', () => {
  const config = defineConfig({
    assets,
    screen,
    store,
    name: 'Networks',
    localization: { fallback: 'en', languages: ['en', 'fr'] },
    params: { speed: { type: 'number', label: 'Speed', default: 1 } },
    versions: { first: { params: { speed: 2 } }, second: {} },
    networks: {
      applovin: { params: { speed: 3 } },
      adn: {
        params: { speed: 4 },
        audio: false,
        assets: { exclude: ['images/extra.png'] },
        completion: { duration: 9 },
      },
      mintegral: {},
      tiktok: { params: { speed: 5 } },
      snapchat: {},
    },
    analytics: {
      buildId: 'NET_TEST',
      destinations: {
        test: { type: 'posthog', endpoint: 'https://example.com', projectToken: 'phc_test' },
      },
      routes: { adn: 'test', tiktok: 'test', snapchat: false },
    },
  });
  const variants = createVariants(config);
  expect(variants).toHaveLength(20);
  expect(new Set(variants.map((v) => v.id)).size).toBe(20);
  for (const variant of variants.filter((v) => v.network === 'adn')) {
    expect(variant).toMatchObject({
      params: { speed: 4 },
      audio: false,
      completion: { duration: 9 },
      analytics: { buildId: 'NET_TEST' },
    });
    expect(variant.assets.exclude).toContain('images/extra.png');
    expect(variant.assets.exclude).toContain('sounds/**');
  }
  for (const variant of variants.filter((v) => v.network === 'tiktok')) {
    expect(variant).toMatchObject({ params: { speed: 5 }, analytics: { buildId: 'NET_TEST' } });
  }
  for (const variant of variants.filter((v) => v.network === 'applovin')) {
    expect(variant).toMatchObject({ params: { speed: 3 }, audio: true, analytics: false });
  }
  for (const variant of variants.filter((v) => v.network === 'snapchat')) {
    expect(variant.analytics).toBe(false);
  }
});

it('keeps network export labels separate from variant and analytics identity', () => {
  const config = defineConfig({
    name: 'Labels',
    localization: { fallback: 'en', languages: ['en'] },
    assets,
    screen,
    store,
    networks: { meta: { exportName: 'Facebook' }, adn: { exportName: 'Helix' } },
    analytics: {
      buildId: 'LABELS',
      destinations: {
        test: { type: 'posthog', endpoint: 'https://example.com', projectToken: 'phc_test' },
      },
      routes: { meta: 'test', adn: 'test' },
    },
  });
  expect(config.networks.meta?.exportName).toBe('Facebook');
  expect(
    createVariants(config).map(({ network, id, analytics }) => ({ network, id, analytics })),
  ).toEqual([
    expect.objectContaining({
      network: 'adn',
      id: 'default/adn/en',
      analytics: expect.objectContaining({ buildId: 'LABELS' }),
    }),
    expect.objectContaining({
      network: 'meta',
      id: 'default/meta/en',
      analytics: expect.objectContaining({ buildId: 'LABELS' }),
    }),
  ]);
});

it.each([
  '',
  ' ',
  '../label',
  'folder\\label',
  'bad:name',
  '.',
  '..',
  'label.',
  'label ',
  ' label',
  'label.html',
  'label.ZIP',
  'bad\u0000name',
])('rejects unsafe network exportName %j', (exportName) => {
  expect(() =>
    defineConfig({
      name: 'Labels',
      localization: { fallback: 'en', languages: ['en'] },
      assets,
      screen,
      store,
      networks: { meta: { exportName } },
    }),
  ).toThrow(/exportName/u);
});

it('does not accept exportName as a version override', () => {
  expect(() =>
    defineConfig({
      name: 'Labels',
      localization: { fallback: 'en', languages: ['en'] },
      assets,
      screen,
      store,
      versions: {
        // @ts-expect-error Export labels are specific to networks, never versions.
        first: { exportName: 'other' },
      },
    }),
  ).toThrow(/exportName/u);
});
