#!/usr/bin/env node
/**
 * Generates every app, store and web icon from ONE source design:
 * mobile/assets/icon.png (the 1024 px OwnerPing tile: navy rounded square
 * with the white QR car and the teal "ping" signal, on a white margin).
 *
 *   node scripts/generate-icons.mjs
 *
 * The script lifts the artwork (car + signal) off the navy tile, rebuilds the
 * navy gradient behind it, and writes:
 *   - Android legacy icons      mipmap-<density>/ic_launcher.png
 *   - Android adaptive icon     mipmap-<density>/ic_launcher_{foreground,background,monochrome}.png
 *                               mipmap-anydpi-v26/ic_launcher.xml (with a themed/monochrome layer)
 *   - iOS app icons             every size listed in AppIcon.appiconset/Contents.json (opaque)
 *   - Google Play icon          mobile/store/play-icon-512.png (512x512, opaque, full bleed)
 *   - Web                       app/icon.png, app/apple-icon.png, public/icons/*.png
 *   - Website logo              public/brand/logo-mark.png (the header and footer mark)
 *
 * It uses sharp, which Next.js already installs (no extra dependency).
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const sharp = require(require.resolve("sharp", { paths: [dirname(require.resolve("next/package.json"))] }));

const SOURCE = join(root, "mobile", "assets", "icon.png");
const RES = join(root, "mobile", "android", "app", "src", "main", "res");
const IOS = join(root, "mobile", "ios", "Runner", "Assets.xcassets", "AppIcon.appiconset");

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const hex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

async function loadSource() {
  const { data, info } = await sharp(SOURCE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const at = (x, y) => {
    const i = (y * W + x) * 3;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const dark = (x, y) => lum(...at(x, y)) < 100;
  // Tile bounds: first/last dark pixel through the middle row and column.
  const mid = Math.floor(W / 2);
  let x0 = 0, x1 = W - 1, y0 = 0, y1 = info.height - 1;
  while (!dark(x0, mid)) x0++;
  while (!dark(x1, mid)) x1--;
  while (!dark(mid, y0)) y0++;
  while (!dark(mid, y1)) y1--;
  // Corner radius from where row k (just inside the top edge) turns dark at
  // offset d: the arc satisfies (r - d)^2 + (r - k)^2 = r^2, so
  // r = (d + k) + sqrt(2dk).
  const k = 3;
  let d = 0;
  while (!dark(x0 + d, y0 + k) && d < (x1 - x0) / 2) d++;
  const radius = Math.round(d + k + Math.sqrt(2 * d * k));
  return { data, W, at, tile: { x0, y0, size: Math.min(x1 - x0, y1 - y0) + 1, radius } };
}

/** Artwork layer (RGBA, tile-sized): bright pixels inside the rounded tile. */
function artworkLayer(src) {
  const { x0, y0, size, radius } = src.tile;
  const inset = 8; // skip the anti-aliased tile edge
  const out = Buffer.alloc(size * size * 4);
  const inside = (x, y) => {
    const rr = radius - inset;
    const cx = Math.min(Math.max(x, rr + inset), size - 1 - rr - inset);
    const cy = Math.min(Math.max(y, rr + inset), size - 1 - rr - inset);
    return (x - cx) ** 2 + (y - cy) ** 2 <= rr * rr && x >= inset && y >= inset && x < size - inset && y < size - inset;
  };
  let minX = size, minY = size, maxX = 0, maxY = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [rv, gv, bv] = src.at(x0 + x, y0 + y);
      const a = inside(x, y) ? clamp01((lum(rv, gv, bv) - 70) / 80) : 0;
      const o = (y * size + x) * 4;
      out[o] = rv;
      out[o + 1] = gv;
      out[o + 2] = bv;
      out[o + 3] = Math.round(a * 255);
      if (a > 0.5) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
  }
  return { rgba: out, size, bbox: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 } };
}

/** Navy gradient sampled from the tile (left/right bands avoid the artwork). */
function gradientStops(src) {
  const { x0, y0, size } = src.tile;
  const sample = (fy) => {
    const acc = [0, 0, 0];
    let n = 0;
    const y = y0 + Math.round(size * fy);
    for (const fx of [0.1, 0.15, 0.85, 0.9]) {
      const c = src.at(x0 + Math.round(size * fx), y);
      acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; n++;
    }
    return acc.map((v) => v / n);
  };
  return { top: sample(0.1), bottom: sample(0.9) };
}

const gradientSvg = (px, { top, bottom }) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(top)}"/><stop offset="1" stop-color="${hex(bottom)}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`
  );

const artPng = (art) => sharp(art.rgba, { raw: { width: art.size, height: art.size, channels: 4 } }).png().toBuffer();

/** Opaque, full-bleed square (iOS, Play, apple-touch, maskable): tile → whole canvas. */
async function fullBleed(art, stops, px, scale = 1) {
  const inner = Math.round(px * scale);
  const artBuf = await sharp(await artPng(art)).resize(inner, inner).toBuffer();
  return sharp(gradientSvg(px, stops))
    .composite([{ input: artBuf, left: Math.round((px - inner) / 2), top: Math.round((px - inner) / 2) }])
    .flatten({ background: hex(stops.bottom) })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** Rounded tile with transparent corners (Android legacy, favicon, PWA icons). */
async function roundedTile(art, stops, px, margin = 0.06, radius = 0.2) {
  const tile = Math.round(px * (1 - 2 * margin));
  const opaque = await fullBleed(art, stops, tile);
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${tile}" height="${tile}"><rect width="${tile}" height="${tile}" rx="${tile * radius}" ry="${tile * radius}" fill="#fff"/></svg>`
  );
  const rounded = await sharp(opaque).ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  const off = Math.round((px - tile) / 2);
  return sharp({ create: { width: px, height: px, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: rounded, left: off, top: off }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * Adaptive-icon layer (108 dp canvas): the artwork alone, centred and sized so
 * its bounding box stays inside the 66 dp safe circle every launcher mask keeps.
 */
async function adaptiveLayer(art, px, monochrome = false) {
  const { bbox } = art;
  const crop = await sharp(await artPng(art)).extract({ left: bbox.x, top: bbox.y, width: bbox.w, height: bbox.h }).toBuffer();
  const halfDiagonal = Math.hypot(bbox.w, bbox.h) / 2;
  const scale = (px * (31 / 108)) / halfDiagonal; // 31 dp of the 33 dp safe radius
  const w = Math.round(bbox.w * scale);
  const h = Math.round(bbox.h * scale);
  let layer = await sharp(crop).resize(w, h).toBuffer();
  if (monochrome) {
    // White silhouette; Android tints it with the user's theme colour.
    const { data, info } = await sharp(layer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 255;
    layer = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  }
  return sharp({ create: { width: px, height: px, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: layer, left: Math.round((px - w) / 2), top: Math.round((px - h) / 2) }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

function write(path, buf) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
  console.log("wrote", path.slice(root.length + 1).replace(/\\/g, "/"));
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

async function main() {
  const src = await loadSource();
  const art = artworkLayer(src);
  const stops = gradientStops(src);

  for (const [d, k] of Object.entries(DENSITIES)) {
    write(join(RES, `mipmap-${d}`, "ic_launcher.png"), await roundedTile(art, stops, Math.round(48 * k)));
    const layer = Math.round(108 * k);
    write(join(RES, `mipmap-${d}`, "ic_launcher_foreground.png"), await adaptiveLayer(art, layer));
    write(join(RES, `mipmap-${d}`, "ic_launcher_monochrome.png"), await adaptiveLayer(art, layer, true));
    write(
      join(RES, `mipmap-${d}`, "ic_launcher_background.png"),
      await sharp(gradientSvg(layer, stops)).removeAlpha().png({ compressionLevel: 9 }).toBuffer()
    );
  }
  write(
    join(RES, "mipmap-anydpi-v26", "ic_launcher.xml"),
    Buffer.from(
      `<?xml version="1.0" encoding="utf-8"?>
<!-- GENERATED by scripts/generate-icons.mjs from mobile/assets/icon.png. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
`
    )
  );

  const contents = JSON.parse(readFileSync(join(IOS, "Contents.json"), "utf8"));
  const done = new Set();
  for (const img of contents.images) {
    if (!img.filename || done.has(img.filename)) continue;
    done.add(img.filename);
    const px = Math.round(parseFloat(img.size) * parseFloat(img.scale));
    write(join(IOS, img.filename), await fullBleed(art, stops, px));
  }

  write(join(root, "mobile", "store", "play-icon-512.png"), await fullBleed(art, stops, 512));
  write(join(root, "app", "icon.png"), await roundedTile(art, stops, 512));
  write(join(root, "app", "apple-icon.png"), await fullBleed(art, stops, 180));
  write(join(root, "public", "icons", "icon-192.png"), await roundedTile(art, stops, 192));
  write(join(root, "public", "icons", "icon-512.png"), await roundedTile(art, stops, 512));
  // Maskable: artwork inside the central 80 % safe zone.
  write(join(root, "public", "icons", "maskable-512.png"), await fullBleed(art, stops, 512, 0.8));
  // The website's logo (shown at 32 px): the same tile as the app, sharp up to 3x screens.
  write(join(root, "public", "brand", "logo-mark.png"), await roundedTile(art, stops, 96, 0));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
