import { test, expect } from "@playwright/test";
import { getGoogleAuthProblemMessage } from "../../components/auth/GoogleSignInSection";

// Better Auth error shapes seen from POST /api/auth/sign-in/social.
test.describe("Google sign-in error messages say what went wrong", () => {
  test("untrusted origin (403 INVALID_ORIGIN) names the address", () => {
    const m = getGoogleAuthProblemMessage({ status: 403, code: "INVALID_ORIGIN", message: "Invalid origin" }, "http://192.168.1.20:3000");
    expect(m).toContain("isn't allowed from this address (http://192.168.1.20:3000)");
    expect(m).toContain("AUTH_TRUSTED_ORIGINS");
  });

  test("rate limit, 5xx without a JSON body, network", () => {
    expect(getGoogleAuthProblemMessage({ status: 429, message: "Too many requests. Please try again later." })).toMatch(/Too many sign-in attempts/);
    expect(getGoogleAuthProblemMessage({ status: 504, statusText: "Gateway Timeout" })).toBe(
      "The server had a problem (HTTP 504). Please try again in a moment."
    );
    expect(getGoogleAuthProblemMessage(new TypeError("Failed to fetch"))).toMatch(/Network error/);
  });

  test("provider not configured and unknown errors keep their status/code", () => {
    expect(getGoogleAuthProblemMessage({ status: 404, code: "PROVIDER_NOT_FOUND", message: "Provider not found" })).toMatch(/configured/);
    expect(getGoogleAuthProblemMessage({ status: 403, code: "INVALID_CALLBACKURL", message: "Invalid callbackURL" })).toBe(
      "Google sign-in failed (403 INVALID_CALLBACKURL). Please try again."
    );
    expect(getGoogleAuthProblemMessage(undefined)).toBe("Google sign-in failed. Please try again.");
  });
});
