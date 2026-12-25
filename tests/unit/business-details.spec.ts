import { execFileSync } from "node:child_process";
import { test, expect } from "@playwright/test";
import { business, effectiveDateLabel, postalAddress, registeredOffice } from "@/lib/business";

/**
 * config/business.json is the single source of business/legal details. The
 * app's mobile/lib/core/business.dart must be the generated copy of it.
 */
test("mobile/lib/core/business.dart is generated from config/business.json", () => {
  // The generator's --check mode exits non-zero when the Dart copy is stale.
  const out = execFileSync(process.execPath, ["scripts/sync-business-details.mjs", "--check"], { encoding: "utf8" });
  expect(out).toContain("up to date");
});

test("business details are complete and well formed", () => {
  expect(business.productName).toBe("OwnerPing");
  expect(business.websiteUrl).toMatch(/^https:\/\/[^/]+$/);
  expect(business.operator.name.trim()).not.toBe("");
  expect(business.grievanceOfficer.name.trim()).not.toBe("");
  expect(business.contact.supportEmail).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/);
  expect(business.contact.salesEmail).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/);
  expect(business.contact.phoneE164).toMatch(/^\+91\d{10}$/);
  expect(business.contact.phoneDisplay.replace(/\s/g, "")).toBe(business.contact.phoneE164);
  expect(postalAddress()).toContain(business.operator.address.postalCode);
  // The operator is a company: its CIN and registered office are shown (Companies Act, 2013, s. 12(3)(c)).
  expect(business.operator.cin).toMatch(/^[UL]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/);
  expect(registeredOffice()).toContain(business.operator.registeredOffice.postalCode);
  expect(business.legal.minimumAge).toBeGreaterThanOrEqual(18);
  expect(effectiveDateLabel()).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
});
