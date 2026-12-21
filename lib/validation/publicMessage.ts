import { z } from "zod";
import { CONTACT_REASONS } from "@/types";

const REASON_IDS = CONTACT_REASONS.map((r) => r.id) as [string, ...string[]];

const maxChars = Number(process.env.MESSAGE_MAX_CHARS ?? 500);

const messageBody = z
  .string({ required_error: "Message is required", invalid_type_error: "Message is required" })
  .trim()
  .min(1, "Message is required")
  .max(maxChars, `Message must be ${maxChars} characters or fewer.`);

export const startConversationSchema = z.object({
  publicToken: z.string().trim().min(1, "This QR code isn't valid.").max(64, "This QR code isn't valid."),
  reason: z.enum(REASON_IDS, { errorMap: () => ({ message: "Choose a reason for contacting the owner." }) }),
  body: messageBody,
});

export const replyMessageSchema = z.object({
  body: messageBody,
});

export type StartConversationInput = z.infer<typeof startConversationSchema>;
export type ReplyMessageInput = z.infer<typeof replyMessageSchema>;
