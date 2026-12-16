import { z } from 'zod';

import { requiredStringSchema } from './base.js';

/** Startup screen Replayable shows until the playable takes over. */
export const loadingSchema = z
  .strictObject({
    /** Project-relative image shown above the loading spinner. */
    logo: requiredStringSchema.optional(),
    /**
     * `ready` removes the screen after primary loading. `manual` keeps an opaque
     * screen until the playable calls `playable.loading.dismiss()`.
     */
    dismiss: z.enum(['ready', 'manual']).default('ready'),
  })
  .default({ dismiss: 'ready' });
