import type { DefaultCategory, DefaultDesign } from "@/lib/stickers/defaults";
import { stickerLayout } from "@/lib/stickers/layout";

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

/**
 * INSERTs for the starting catalogue: every design Coming Soon and Premium at
 * the default price. Used once, in the designer_stickers migration.
 */
export function stickerSeedSql(categories: DefaultCategory[], designs: DefaultDesign[]): string {
  const rows = [
    `INSERT INTO "StickerSettings" ("id") VALUES ('default');`,
    ...categories.map(
      (c, i) => `INSERT INTO "StickerCategory" ("id","name","sortOrder") VALUES (${q(c.id)},${q(c.name)},${(i + 1) * 10});`
    ),
    ...designs.map(
      (d, i) =>
        `INSERT INTO "StickerDesign" ("id","categoryId","name","description","status","pricing","layout","sortOrder") VALUES (${q(d.id)},${q(d.categoryId)},${q(d.name)},${q(d.description)},'COMING_SOON','PREMIUM',${q(JSON.stringify(stickerLayout.parse(d.layout)))}::jsonb,${(i + 1) * 10});`
    ),
  ];
  return rows.join("\n") + "\n";
}
