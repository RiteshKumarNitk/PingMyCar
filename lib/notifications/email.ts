import { Resend } from "resend";

/**
 * No email provider is required to run this app locally. Without
 * RESEND_API_KEY, the email is logged to the server console instead of sent.
 */
export async function sendEmail({ to, subject, text }: { to: string; subject: string; text: string }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ALERT_EMAIL_FROM ?? "OwnerPing <onboarding@resend.dev>";

  if (!apiKey) {
    // S-08: the body can contain a visitor's message and private links — it
    // is printed only in development, never in production logs.
    if (process.env.NODE_ENV === "production") {
      console.warn("[email] skipped: RESEND_API_KEY is not configured");
    } else {
      console.log(`[dev email] to=${to} subject="${subject}"\n${text}`);
    }
    return;
  }

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({ from, to, subject, text });
  if (error) {
    console.error("[email] send failed:", error);
  }
}
