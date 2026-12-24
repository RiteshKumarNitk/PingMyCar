import { test, expect, type Page, type Locator } from "@playwright/test";
import { signInWithGoogleAndOnboard, type TestOwner } from "../helpers/auth";
import { deleteUserById, testDb } from "../helpers/db";

/**
 * Theme: visitor pages follow the phone's dark setting (a QR is often
 * scanned at night); the owner dashboard stays light. The plate chip looks
 * the same wherever a registration number is shown.
 */

/** Perceived lightness (0 black … 1 white) of an element's computed colour. */
async function lightness(el: Locator, prop: "backgroundColor" | "color" = "backgroundColor") {
  return el.evaluate((node, p) => {
    const value = getComputedStyle(node)[p];
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.fillStyle = value; // the canvas normalises oklch()/rgb() for us
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }, prop);
}

const bodyLightness = (page: Page) => lightness(page.locator("body"));

test.describe("theme", () => {
  let owner: TestOwner | undefined;
  let publicToken: string;

  test.beforeEach(async ({ page }) => {
    owner = await signInWithGoogleAndOnboard(page, { name: "Theme Tester", vehicleName: "Baleno" });
    const vehicle = await testDb.vehicle.update({
      where: { id: (await testDb.vehicle.findFirstOrThrow({ where: { ownerId: owner!.userId } })).id },
      data: { registrationNumber: "KA01AB1234" },
    });
    // The plate is private by default; this owner chose to show it.
    await testDb.vehicleProfile.update({ where: { vehicleId: vehicle.id }, data: { showRegistrationNumber: true } });
    publicToken = vehicle.publicToken;
  });

  test.afterEach(async () => {
    await deleteUserById(owner?.userId);
  });

  test("visitor page follows the phone's dark setting; the dashboard stays light", async ({ page, browser }) => {
    const visitor = await browser.newContext({ colorScheme: "dark" });
    const v = await visitor.newPage();
    await v.goto(`/v/${publicToken}`);
    await expect(v.getByRole("button", { name: /Lights and doors/ })).toBeVisible();

    expect(await bodyLightness(v)).toBeLessThan(0.15);
    // Text stays readable on the dark card: light ink, light muted text.
    const legend = v.locator("legend").first();
    expect(await lightness(legend, "color")).toBeGreaterThan(0.8);
    expect(await lightness(v.getByText("You don't need to share your phone number or email."), "color")).toBeGreaterThan(0.6);
    await visitor.close();

    // Same phone setting, owner dashboard: still the light theme.
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/dashboard/vehicles");
    await expect(page.locator("ul.stagger > li").first()).toBeVisible();
    expect(await bodyLightness(page)).toBeGreaterThan(0.9);
  });

  test("light phones get the light visitor page, with darker supporting text", async ({ browser }) => {
    const visitor = await browser.newContext({ colorScheme: "light" });
    const v = await visitor.newPage();
    await v.goto(`/v/${publicToken}`);
    await expect(v.getByRole("button", { name: /Lights and doors/ })).toBeVisible();
    expect(await bodyLightness(v)).toBeGreaterThan(0.9);
    const note = v.getByText("You don't need to share your phone number or email.");
    expect(await lightness(note, "color")).toBeLessThan(0.35);
    expect(await note.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(15);
    await visitor.close();
  });

  test("the plate chip is the same on the visitor page and the dashboard", async ({ page, browser }) => {
    const style = (el: Locator) =>
      el.evaluate((node) => {
        const s = getComputedStyle(node);
        return { font: s.fontFamily, numeric: s.fontVariantNumeric, transform: s.textTransform, weight: s.fontWeight };
      });

    await page.goto("/dashboard/vehicles");
    const owned = await style(page.getByText("KA01AB1234", { exact: true }));

    const visitor = await browser.newContext();
    const v = await visitor.newPage();
    await v.goto(`/v/${publicToken}`);
    const shown = await style(v.getByText("KA01AB1234", { exact: true }));
    await visitor.close();

    expect(owned.font).toContain("Inter");
    expect(owned.numeric).toContain("tabular-nums");
    expect(owned.transform).toBe("uppercase");
    expect(owned.weight).toBe("600");
    expect(shown).toEqual(owned);
  });
});
