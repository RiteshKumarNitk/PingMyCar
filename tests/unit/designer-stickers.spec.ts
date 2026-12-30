import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { DEFAULT_CATEGORIES, DEFAULT_DESIGNS } from "@/lib/stickers/defaults";
import { artworkLayout, layoutTexts, stickerLayout, withTexts } from "@/lib/stickers/layout";
import { readImageInfo } from "@/lib/stickers/artwork";
import { renderSticker } from "@/lib/stickers/render";
import { designAccess, designPrice, formatRupees } from "@/lib/stickers/rules";
import { stickerSeedSql } from "@/lib/stickers/seedSql";
import { designInput } from "@/lib/stickers/validation";
import { buildA4DesignPdf } from "@/lib/qr/a4Pdf";
import { qrPngBuffer } from "@/lib/qr/png";

const URL = "https://pingmycar.test/v/SCANTOKEN";
const settings = { defaultPremiumPricePaise: 1000, comingSoonLabel: "Coming Soon", premiumFreeForNow: true };
const hatchback = () => stickerLayout.parse(DEFAULT_DESIGNS[0]!.layout);

test("only an active design can be downloaded; premium follows the admin's setting", () => {
  const design = (status: "HIDDEN" | "COMING_SOON" | "ACTIVE", pricing: "FREE" | "PREMIUM") => ({ status, pricing, pricePaise: null });
  const locked = { ...settings, premiumFreeForNow: false };
  expect(designAccess(design("COMING_SOON", "FREE"), settings)).toBe("coming-soon");
  expect(designAccess(design("HIDDEN", "FREE"), settings)).toBe("coming-soon");
  expect(designAccess(design("ACTIVE", "FREE"), locked)).toBe("open");
  expect(designAccess(design("ACTIVE", "PREMIUM"), settings)).toBe("open");
  expect(designAccess(design("ACTIVE", "PREMIUM"), locked)).toBe("locked");
});

test("prices: free is 0, premium uses its own price or the default", () => {
  expect(designPrice({ status: "ACTIVE", pricing: "FREE", pricePaise: 900 }, settings)).toBe(0);
  expect(designPrice({ status: "ACTIVE", pricing: "PREMIUM", pricePaise: null }, settings)).toBe(1000);
  expect(designPrice({ status: "ACTIVE", pricing: "PREMIUM", pricePaise: 2550 }, settings)).toBe(2550);
  expect(formatRupees(1000)).toBe("₹10");
  expect(formatRupees(2550)).toBe("₹25.50");
});

test("the migration inserts exactly the starting catalogue, all Coming Soon", () => {
  const sql = readFileSync("prisma/migrations/20261230120000_designer_stickers/migration.sql", "utf8");
  expect(sql).toContain(stickerSeedSql(DEFAULT_CATEGORIES, DEFAULT_DESIGNS));
  expect(sql.match(/'COMING_SOON','PREMIUM'/g)).toHaveLength(DEFAULT_DESIGNS.length);
});

test("a layout that wouldn't scan or print is refused", () => {
  const message = (change: (l: ReturnType<typeof hatchback>) => void) => {
    const l = hatchback();
    change(l);
    return stickerLayout.safeParse(l).error?.issues[0]?.message ?? "ok";
  };
  expect(message(() => {})).toBe("ok");
  expect(message((l) => (l.palette.ink = "#9ca3af"))).toMatch(/dark dots/);
  expect(message((l) => (l.qr.panel = "#111111"))).toMatch(/dark dots/);
  expect(message((l) => (l.qr.x = 5))).toMatch(/inside the sticker/);
  expect(message((l) => (l.printWidthMm = 60))).toMatch(/smaller than 25 mm/);
  expect(message((l) => (l.printWidthMm = 400))).toMatch(/at most 180/);
});

test("nothing an admin types can add markup to the SVG", () => {
  const l = hatchback();
  expect(stickerLayout.safeParse(withTexts(l, ["<script>"])).success).toBe(false);
  expect(stickerLayout.safeParse({ ...l, palette: { ...l.palette, ink: '#000"/><script>' } }).success).toBe(false);
  const badPath = { ...l, layers: [{ type: "path", d: 'M0 0"/><script>', fill: "#000000" }] };
  expect(stickerLayout.safeParse(badPath).success).toBe(false);
  const svg = renderSticker(stickerLayout.parse(withTexts(l, ['A & B "C"'])), URL);
  expect(svg).toContain("A &amp; B &quot;C&quot;");
  expect(layoutTexts(withTexts(l, ["One"]))[0]).toBe("One");
});

test("a design price is optional but bounded", () => {
  const input = { categoryId: DEFAULT_CATEGORIES[0]!.id, name: "Test", description: "", pricing: "PREMIUM", pricePaise: null, layout: DEFAULT_DESIGNS[0]!.layout };
  expect(designInput.safeParse(input).success).toBe(true);
  for (const pricePaise of [0, -100, 10.5, Number.NaN, 5_000_000]) expect(designInput.safeParse({ ...input, pricePaise }).success).toBe(false);
});

test("uploaded artwork: PNG and JPEG sizes come from the bytes, anything else is refused", () => {
  const png = new Uint8Array(qrPngBuffer(URL, 8));
  const info = readImageInfo(png);
  expect(info?.contentType).toBe("image/png");
  expect(info?.width).toBe(info?.height);
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 17, 8, 0x02, 0x58, 0x03, 0x20, 3, 0, 0]);
  expect(readImageInfo(jpeg)).toEqual({ contentType: "image/jpeg", width: 800, height: 600 });
  expect(readImageInfo(new TextEncoder().encode("<svg onload=alert(1)></svg> padding padding"))).toBeNull();
  expect(readImageInfo(new Uint8Array())).toBeNull();
  for (const [w, h] of [[1400, 900], [900, 1400], [1000, 1000]] as const) {
    expect(stickerLayout.safeParse(artworkLayout("57d00000-0000-4000-8000-000000000001", w, h)).success).toBe(true);
  }
});

test("the A4 PDF accepts names the PDF font can't draw", async () => {
  const pdf = await buildA4DesignPdf("मेरी कार 🚗", "City hatchback", { w: 115, h: 61 }, new Uint8Array(qrPngBuffer(URL, 8)));
  expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
});
