#!/usr/bin/env node
/**
 * Writes mobile/lib/core/business.dart from config/business.json, so the app
 * shows exactly the same business details as the website.
 *
 *   node scripts/sync-business-details.mjs          # regenerate
 *   node scripts/sync-business-details.mjs --check  # exit 1 if out of date
 *
 * mobile/test/business_details_test.dart and tests/unit/business-details.spec.ts
 * fail when the two files drift apart.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const jsonPath = join(root, "config", "business.json");
const dartPath = join(root, "mobile", "lib", "core", "business.dart");

const dartString = (s) => `'${String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\$/g, "\\$")}'`;

export function renderDart(b) {
  const a = b.operator.address;
  const l = b.legal;
  const lines = [
    "// GENERATED from config/business.json by scripts/sync-business-details.mjs.",
    "// Do not edit by hand: change the JSON and run the script.",
    "",
    "/// Business and legal details shown in the app (same source as the website).",
    "class Business {",
    "  Business._();",
    "",
    `  static const productName = ${dartString(b.productName)};`,
    `  static const websiteUrl = ${dartString(b.websiteUrl)};`,
    `  static const operatorName = ${dartString(b.operator.name)};`,
    `  static const cin = ${dartString(b.operator.cin)};`,
    `  static const developerBrand = ${dartString(b.operator.developerBrand)};`,
    `  static const developerUrl = ${dartString(b.operator.developerUrl)};`,
    `  static const postalAddress = ${dartString(`${a.line1}, ${a.line2}, ${a.city}, ${a.state} ${a.postalCode}, ${a.country}`)};`,
    `  static const supportEmail = ${dartString(b.contact.supportEmail)};`,
    `  static const salesEmail = ${dartString(b.contact.salesEmail)};`,
    `  static const phoneDisplay = ${dartString(b.contact.phoneDisplay)};`,
    `  static const phoneE164 = ${dartString(b.contact.phoneE164)};`,
    `  static const grievanceOfficerName = ${dartString(b.grievanceOfficer.name)};`,
    `  static const grievanceOfficerEmail = ${dartString(b.grievanceOfficer.email)};`,
    `  static const minimumAge = ${Number(l.minimumAge)};`,
    `  static const supportReplyBusinessDays = ${Number(l.supportReplyBusinessDays)};`,
    "",
    "  // Website pages (Google Play needs the privacy and delete-account links).",
    `  static const privacyPolicyUrl = '${b.websiteUrl}/privacy-policy';`,
    `  static const termsUrl = '${b.websiteUrl}/terms';`,
    `  static const deleteAccountUrl = '${b.websiteUrl}/delete-account';`,
    `  static const contactUrl = '${b.websiteUrl}/contact';`,
    "}",
    "",
  ];
  return lines.join("\n");
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const b = JSON.parse(readFileSync(jsonPath, "utf8"));
  const out = renderDart(b);
  if (process.argv.includes("--check")) {
    let current = "";
    try {
      current = readFileSync(dartPath, "utf8").replace(/\r\n/g, "\n");
    } catch {}
    if (current !== out) {
      console.error("mobile/lib/core/business.dart is out of date. Run: node scripts/sync-business-details.mjs");
      process.exit(1);
    }
    console.log("business.dart is up to date");
  } else {
    writeFileSync(dartPath, out);
    console.log("wrote mobile/lib/core/business.dart");
  }
}
