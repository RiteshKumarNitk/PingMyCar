import { test, expect } from "@playwright/test";
import { clientIp, hashedIp } from "@/lib/security/ip";
import { isAllowedPushEndpoint, registerDeviceSchema, serializeWebPushSubscription } from "@/lib/validation/device";
import { updateVehicleSchema, createVehicleSchema } from "@/lib/validation/vehicle";
import { parseLimit, parsePage } from "@/lib/api/pagination";
import { isLikelyBot } from "@/lib/qr/scanAnalytics";
import { crossOriginRejection } from "@/lib/api/http";
import { qrMatrix } from "@/lib/qr/matrix";
import { qrSvgMarkup } from "@/lib/qr/style";

/**
 * Regression tests for the 2026-12 audit fixes (see docs/IMPROVEMENT_ROADMAP.md).
 * Pure logic only — no DB, no server.
 */

const withEnv = (vars: Record<string, string | undefined>, fn: () => void) => {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
};

test.describe("S-02 clientIp", () => {
  test("ignores the client-controlled leftmost X-Forwarded-For entry", () => {
    withEnv({ VERCEL: undefined, TRUSTED_PROXY_HOPS: undefined }, () => {
      const h = new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" });
      expect(clientIp(h)).toBe("203.0.113.7");
    });
  });

  test("honours TRUSTED_PROXY_HOPS", () => {
    withEnv({ VERCEL: undefined, TRUSTED_PROXY_HOPS: "2" }, () => {
      const h = new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.7, 10.0.0.2" });
      expect(clientIp(h)).toBe("203.0.113.7");
    });
  });

  test("x-vercel-forwarded-for is only trusted on Vercel", () => {
    const h = new Headers({ "x-vercel-forwarded-for": "198.51.100.1", "x-forwarded-for": "203.0.113.7" });
    withEnv({ VERCEL: undefined, TRUSTED_PROXY_HOPS: undefined }, () => expect(clientIp(h)).toBe("203.0.113.7"));
    withEnv({ VERCEL: "1" }, () => expect(clientIp(h)).toBe("198.51.100.1"));
  });

  test("falls back to x-real-ip, then null; hash is stable", () => {
    withEnv({ VERCEL: undefined }, () => {
      expect(clientIp(new Headers({ "x-real-ip": "192.0.2.9" }))).toBe("192.0.2.9");
      expect(clientIp(new Headers())).toBeNull();
      const a = hashedIp({ headers: new Headers({ "x-real-ip": "192.0.2.9" }) });
      expect(a).toMatch(/^[0-9a-f]{64}$/);
      expect(a).not.toContain("192.0.2.9");
    });
  });
});

test.describe("S-04 push endpoint allowlist", () => {
  test("accepts real push services", () => {
    for (const url of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://web.push.apple.com/abc",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
    ]) {
      expect(isAllowedPushEndpoint(url), url).toBe(true);
    }
  });

  test("rejects internal hosts, look-alikes and plain http", () => {
    for (const url of [
      "http://fcm.googleapis.com/fcm/send/abc",
      "https://169.254.169.254/latest/meta-data",
      "https://localhost:3000/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://evilpush.apple.com.example/x",
      "not a url",
    ]) {
      expect(isAllowedPushEndpoint(url), url).toBe(false);
    }
  });

  test("D-05 canonical serialization ignores key order and extra fields", () => {
    const a = registerDeviceSchema.parse({
      keys: { auth: "A", p256dh: "P" },
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      extra: "dropped",
    });
    const b = registerDeviceSchema.parse({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      expirationTime: null,
      keys: { p256dh: "P", auth: "A" },
    });
    expect(serializeWebPushSubscription(a)).toBe(serializeWebPushSubscription(b));
  });
});

test.describe("B-02 vehicle PATCH clearing", () => {
  test("omitted keeps, null/'' clears, text sets", () => {
    expect(updateVehicleSchema.parse({}).color).toBeUndefined();
    expect(updateVehicleSchema.parse({ color: null }).color).toBeNull();
    expect(updateVehicleSchema.parse({ color: "" }).color).toBeNull();
    expect(updateVehicleSchema.parse({ color: "  Red " }).color).toBe("Red");
    expect(updateVehicleSchema.parse({ registrationNumber: "" }).registrationNumber).toBeNull();
    expect(updateVehicleSchema.parse({ photoUrl: "" }).photoUrl).toBeNull();
  });

  test("photoUrl must be https", () => {
    expect(updateVehicleSchema.safeParse({ photoUrl: "http://example.com/a.jpg" }).success).toBe(false);
    expect(updateVehicleSchema.safeParse({ photoUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(updateVehicleSchema.parse({ photoUrl: "https://example.com/a.jpg" }).photoUrl).toBe("https://example.com/a.jpg");
  });

  test("friendly validation messages", () => {
    const r = createVehicleSchema.safeParse({ name: "x".repeat(81), type: "CAR" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toMatch(/80 characters/);
  });
});

test.describe("B-03 pagination parsing", () => {
  test("missing/blank/invalid limit means the default, not 1", () => {
    expect(parseLimit(null)).toBe(20);
    expect(parseLimit("")).toBe(20);
    expect(parseLimit("abc")).toBe(20);
    expect(parseLimit("0")).toBe(1);
    expect(parseLimit("10")).toBe(10);
    expect(parseLimit("999")).toBe(50);
  });

  test("page is 1-based and defensive", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-3")).toBe(1);
    expect(parsePage(["4", "9"])).toBe(4);
  });
});

test.describe("B-07 scan counting", () => {
  test("bots, previews and missing UAs are not scans", () => {
    expect(isLikelyBot(null)).toBe(true);
    expect(isLikelyBot("WhatsApp/2.23.20.0")).toBe(true);
    expect(isLikelyBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isLikelyBot("curl/8.4.0")).toBe(true);
    expect(
      isLikelyBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1")
    ).toBe(false);
  });
});

test.describe("S-12 cross-origin guard", () => {
  const req = (method: string, headers: Record<string, string>) =>
    new Request("https://app.example/api/vehicles", { method, headers });

  test("allows same-origin, safe methods, no Origin, and Bearer clients", () => {
    expect(crossOriginRejection(req("POST", { origin: "https://app.example", host: "app.example" }))).toBeNull();
    expect(crossOriginRejection(req("GET", { origin: "https://evil.example", host: "app.example" }))).toBeNull();
    expect(crossOriginRejection(req("POST", { host: "app.example" }))).toBeNull();
    expect(
      crossOriginRejection(req("DELETE", { origin: "https://evil.example", host: "app.example", authorization: "Bearer t" }))
    ).toBeNull();
  });

  test("refuses a foreign or malformed Origin with code CROSS_ORIGIN", async () => {
    const res = crossOriginRejection(req("POST", { origin: "https://evil.example", host: "app.example" }));
    expect(res?.status).toBe(403);
    expect(await res?.json()).toMatchObject({ code: "CROSS_ORIGIN" });
    expect(crossOriginRejection(req("PATCH", { origin: "null", host: "app.example" }))?.status).toBe(403);
  });
});

test.describe("PF-06 QR matrix", () => {
  test("is memoized per URL and rendering is unchanged by caching", () => {
    const url = "https://app.example/v/abc123";
    expect(qrMatrix(url)).toBe(qrMatrix(url));
    expect(qrSvgMarkup(url)).toBe(qrSvgMarkup(url));
    expect(qrMatrix(url).size).toBeGreaterThan(20);
  });
});
