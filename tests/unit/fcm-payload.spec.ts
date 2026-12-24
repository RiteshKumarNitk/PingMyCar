import { test, expect } from "@playwright/test";
import { buildFcmMessage, ANDROID_MESSAGE_CHANNEL_ID, fcmErrorKind, parseServiceAccount } from "@/lib/notifications/fcm";
import { testNotificationMessage } from "@/lib/notifications/testMessage";

const APP = "https://ping-my-car.vercel.app";

test.describe("FCM message payload", () => {
  const msg = buildFcmMessage(
    "device-token",
    {
      title: "New message about Honda City",
      body: "Lights are on: My number is 98xxxx, call me",
      pushBody: "Lights are on — someone contacted you about your vehicle.",
      conversationId: "0b7c3f7e-1111-2222-3333-444455556666",
      url: `${APP}/dashboard/messages/0b7c3f7e-1111-2222-3333-444455556666`,
    },
    APP,
  ) as { token: string; notification: { title: string; body: string }; data: Record<string, string>; android: { priority: string; notification: { channelId: string; sound: string } } };

  test("targets the app's high-importance message channel", () => {
    expect(msg.android.priority).toBe("high");
    expect(msg.android.notification.channelId).toBe(ANDROID_MESSAGE_CHANNEL_ID);
    expect(ANDROID_MESSAGE_CHANNEL_ID).toBe("ownerping_messages");
    expect(msg.android.notification.sound).toBe("default");
  });

  test("lock-screen text never contains the visitor's message", () => {
    expect(msg.notification.body).toBe("Lights are on — someone contacted you about your vehicle.");
    expect(JSON.stringify(msg)).not.toContain("98xxxx");
  });

  test("data carries only type, conversation id and the app route", () => {
    expect(msg.data).toEqual({
      type: "new_message",
      conversationId: "0b7c3f7e-1111-2222-3333-444455556666",
      route: "/dashboard/messages/0b7c3f7e-1111-2222-3333-444455556666",
    });
  });

  test("falls back to a generic body", () => {
    const m = buildFcmMessage("t", { title: "x", body: "private words" }, APP) as { notification: { body: string } };
    expect(m.notification.body).toBe("Someone contacted you about your vehicle. Tap to open.");
  });

  test("ignores a url on another origin", () => {
    const m = buildFcmMessage("t", { title: "x", body: "y", url: "https://evil.example/dashboard/messages/abc" }, APP) as {
      data: Record<string, string>;
    };
    expect(m.data.route).toBeUndefined();
  });

  test("a test notification is marked as such and opens no conversation", () => {
    const m = buildFcmMessage(
      "t",
      { title: "Test notification", body: "Notifications work.", pushBody: "Notifications work.", url: `${APP}/dashboard/profile`, type: "test" },
      APP,
    ) as { notification: { body: string }; data: Record<string, string> };
    expect(m.data).toEqual({ type: "test", route: "/dashboard/profile" });
    expect(m.notification.body).toBe("Notifications work.");
  });
});

test.describe("FCM server key and send errors", () => {
  // A made-up key: only its shape matters here.
  const key = "-----BEGIN PRIVATE KEY-----\nAAAA\nBBBB\n-----END PRIVATE KEY-----\n";
  const account = { type: "service_account", project_id: "pingmycar-da11d", client_email: "x@pingmycar-da11d.iam.gserviceaccount.com", private_key: key };

  test("reads a correctly pasted key", () => {
    expect(parseServiceAccount(JSON.stringify(account)).private_key).toBe(key);
  });

  test("repairs real line breaks pasted inside the private key", () => {
    const pasted = JSON.stringify(account).replace(/\\n/g, "\n"); // invalid JSON, as a dashboard paste often is
    expect(() => JSON.parse(pasted)).toThrow();
    const parsed = parseServiceAccount(pasted);
    expect(parsed.project_id).toBe("pingmycar-da11d");
    expect(parsed.private_key).toBe(key);
  });

  test("repairs a key whose line breaks stayed written as \\n", () => {
    const doubled = JSON.stringify({ ...account, private_key: key.replace(/\n/g, "\\n") });
    expect(parseServiceAccount(doubled).private_key).toBe(key);
  });

  test("names what is wrong, never the key", () => {
    expect(() => parseServiceAccount("{not json")).toThrow("not valid JSON");
    expect(() => parseServiceAccount(JSON.stringify({ project_id: "p" }))).toThrow("client_email or private_key missing");
  });

  test("a sender mismatch is a server problem, not a dead phone", () => {
    expect(fcmErrorKind("messaging/mismatched-credential")).toBe("sender-mismatch");
    expect(fcmErrorKind("messaging/registration-token-not-registered")).toBe("token-expired");
    expect(fcmErrorKind("app/invalid-credential")).toBe("credentials");
    expect(fcmErrorKind(undefined)).toBe("other");
  });

  test("the website says when phone alerts fail on the server side", () => {
    const web = { configured: true, devices: 1, delivered: 0 };
    expect(testNotificationMessage({ web, mobile: { configured: true, devices: 1, delivered: 0, error: "sender-mismatch" } })).toBe(
      "Phone alerts aren't working on our side right now, so the test didn't reach your phone. Try again later."
    );
  });
});
