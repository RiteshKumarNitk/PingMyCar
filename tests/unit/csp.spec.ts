import { test, expect } from "@playwright/test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "../..");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

test.describe("CSP (S-06)", () => {
  test("next.config enforces the policy unless CSP_REPORT_ONLY=1", () => {
    const config = readFileSync(path.join(root, "next.config.ts"), "utf8");
    expect(config).toContain('reportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy"');
    expect(config).toContain('process.env.CSP_REPORT_ONLY === "1"');
    // No eval in production builds.
    expect(config).toMatch(/isProd \? "" : " 'unsafe-eval'"/);
  });

  test("zod is only imported through lib/validation/zod.ts (jitless: no eval probe in the browser)", () => {
    const offenders = ["app", "components", "lib"]
      .flatMap((d) => sources(path.join(root, d)))
      .filter((f) => !f.endsWith(path.join("lib", "validation", "zod.ts")))
      .filter((f) => /from ["']zod(\/[^"']*)?["']/.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(root, f));
    expect(offenders).toEqual([]);
    expect(readFileSync(path.join(root, "lib/validation/zod.ts"), "utf8")).toContain("z.config({ jitless: true })");
  });
});
