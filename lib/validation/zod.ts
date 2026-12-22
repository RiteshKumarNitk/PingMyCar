import { z } from "zod";

/**
 * The one place the app imports zod from.
 *
 * zod 4 probes for JIT compilation with `Function("")` on first parse. The
 * enforced CSP (no 'unsafe-eval', S-06) blocks that probe in the browser,
 * which works (zod falls back) but logs a CSP violation on every page with
 * a form. `jitless` skips the probe; the interpreted parser is plenty fast
 * for these small schemas.
 */
z.config({ jitless: true });

export { z };
export type { ZodError, ZodType } from "zod";
