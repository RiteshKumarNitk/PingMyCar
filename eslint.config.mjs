// A-07: the standard Next.js lint rules (React, hooks, accessibility, Next.js
// pitfalls and TypeScript). Run with `pnpm lint`; CI runs it on every push.
// `next build` skips ESLint (next.config.ts), so a lint finding never blocks
// a production deploy on its own.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "mobile/**",
      "public/**",
      "test-results/**",
      "playwright-report/**",
      "next-env.d.ts",
      // One-off rename script kept for reference, not part of the app.
      "replace_brand.js",
    ],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];

export default eslintConfig;
