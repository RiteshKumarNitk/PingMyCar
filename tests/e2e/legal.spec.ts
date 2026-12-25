import { test, expect } from "@playwright/test";
import { business } from "@/lib/business";

/**
 * Store and legal readiness: every policy page renders the details from
 * config/business.json, the footer links to all of them, and the sitemap
 * lists them. Google Play needs the privacy and delete-account URLs.
 */
const PAGES: { path: string; heading: RegExp }[] = [
  { path: "/privacy-policy", heading: /Privacy Policy/ },
  { path: "/terms", heading: /Terms & Conditions/ },
  { path: "/refund-policy", heading: /Refund & Cancellation Policy/ },
  { path: "/shipping-policy", heading: /Shipping & Delivery Policy/ },
  { path: "/cookie-policy", heading: /Cookie Policy/ },
  { path: "/delete-account", heading: /Delete your OwnerPing account/ },
  { path: "/contact", heading: /Need help\?/ },
];

for (const { path, heading } of PAGES) {
  test(`${path} renders with the operator's details`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.locator("main, body").first()).toContainText(business.operator.name);
    await expect(page.locator("main, body").first()).toContainText(business.contact.supportEmail);
  });
}

test("privacy policy names the operator and the Grievance Officer with response times", async ({ page }) => {
  await page.goto("/privacy-policy");
  const g = page.locator("#grievance-officer");
  await expect(g).toContainText(`Grievance Officer: ${business.grievanceOfficer.name}`);
  await expect(g).toContainText(`${business.legal.grievanceAcknowledgeHours} hours`);
  await expect(g).toContainText(`${business.legal.grievanceResolveDays} days`);
  await expect(page.getByText(`aged ${business.legal.minimumAge} or older`)).toBeVisible();
  await expect(page.locator("main")).toContainText(`${business.operator.name} (CIN ${business.operator.cin})`);
  await expect(page.locator("main")).toContainText(`Registered office: ${business.operator.registeredOffice.line1}`);
});

test("delete-account page explains deletion without the app", async ({ page }) => {
  await page.goto("/delete-account");
  await expect(page.getByText("On the website (no app needed):")).toBeVisible();
  await expect(page.getByText("By email:")).toBeVisible();
});

test("footer links to every policy and shows the contact routes", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  for (const label of ["Privacy Policy", "Terms & Conditions", "Refund & Cancellation", "Shipping & Delivery", "Cookie Policy", "Delete account", "Contact us"]) {
    await expect(footer.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  await expect(footer.getByRole("link", { name: business.contact.phoneDisplay })).toHaveAttribute("href", `tel:${business.contact.phoneE164}`);
  await expect(footer).toContainText(business.operator.name);
  await expect(footer).toContainText(`CIN ${business.operator.cin}`);
});

test("sign-in shows the age requirement and the consent links", async ({ page }) => {
  for (const path of ["/login", "/signup"]) {
    await page.goto(path);
    await expect(page.getByText(`you confirm you are ${business.legal.minimumAge} or older`)).toBeVisible();
    await expect(page.getByRole("link", { name: "Terms & Conditions" }).first()).toHaveAttribute("href", "/terms");
    await expect(page.getByRole("link", { name: "Privacy Policy" }).first()).toHaveAttribute("href", "/privacy-policy");
  }
});

test("sitemap lists the policy pages", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/privacy-policy", "/terms", "/refund-policy", "/shipping-policy", "/cookie-policy", "/delete-account", "/contact"]) {
    expect(xml).toContain(`${path}</loc>`);
  }
});

/**
 * Phones to desktops: no sideways scrolling on any policy page (long emails,
 * the cookie table and the address must wrap or scroll inside their box).
 * Set PMC_WEB_SHOTS=<dir> to also save full-page screenshots for review.
 */
const WIDTHS = [320, 360, 768, 1280];
for (const width of WIDTHS) {
  test(`policy pages fit a ${width}px wide screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const { path } of PAGES) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} scrolls sideways at ${width}px`).toBeLessThanOrEqual(0);
      if (process.env.PMC_WEB_SHOTS) {
        await page.screenshot({
          path: `${process.env.PMC_WEB_SHOTS}/${path.slice(1) || "home"}-${width}.png`,
          fullPage: true,
        });
      }
    }
  });
}
