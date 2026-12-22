import { test, expect, type Page } from "@playwright/test";
import { signInWithGoogleAndOnboard, type TestOwner } from "../helpers/auth";
import { deleteUserById } from "../helpers/db";

/**
 * Motion is decoration: it must never hide content for long, and it must
 * switch off completely for people who ask the OS for reduced motion.
 */
test.describe("motion", () => {
  let owner: TestOwner | undefined;

  test.beforeEach(async ({ page }) => {
    owner = await signInWithGoogleAndOnboard(page, { name: "Motion Tester", vehicleName: "Swift" });
  });

  test.afterEach(async () => {
    await deleteUserById(owner?.userId);
  });

  async function firstListItemAnimation(page: Page) {
    await page.goto("/dashboard/vehicles");
    const item = page.locator("ul.stagger > li").first();
    await expect(item).toBeVisible();
    return item.evaluate((el) => {
      const s = getComputedStyle(el);
      return { name: s.animationName, duration: s.animationDuration, delay: s.animationDelay };
    });
  }

  test("dashboard lists stagger in, briefly", async ({ page }) => {
    const a = await firstListItemAnimation(page);
    expect(a.name).toBe("pmc-enter");
    expect(parseFloat(a.duration)).toBeLessThanOrEqual(0.3);
    // The longest wait is capped (6th item onward), so no item hides long.
    const capped = await page.evaluate(() => {
      const probe = document.createElement("ul");
      probe.className = "stagger";
      probe.innerHTML = "<li></li>".repeat(9);
      document.body.append(probe);
      const delays = [...probe.children].map((li) => parseFloat(getComputedStyle(li).animationDelay));
      probe.remove();
      return delays;
    });
    expect(capped.slice(0, 6)).toEqual([0, 0.035, 0.07, 0.105, 0.14, 0.175]);
    expect(Math.max(...capped)).toBe(0.175);
  });

  test("reduced motion: no delays, effectively no animation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const a = await firstListItemAnimation(page);
    expect(parseFloat(a.delay)).toBe(0);
    expect(parseFloat(a.duration)).toBeLessThan(0.001);
  });
});
