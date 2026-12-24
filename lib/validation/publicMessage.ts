import { z } from "@/lib/validation/zod";

/**
 * Messages are chosen, never typed: clients send ids of an admin-managed
 * category and predefined message, and the server builds the text from the
 * database (lib/templates/store.ts). Any `body` or `reason` a client still
 * sends is ignored.
 */

const templateId = (message: string) => z.uuid({ error: message });

export const startConversationSchema = z.object({
  publicToken: z.string().trim().min(1, "This QR code isn't valid.").max(64, "This QR code isn't valid."),
  categoryId: templateId("Choose what this is about."),
  messageId: templateId("Choose a message to send."),
});

/**
 * Replies (owner or visitor follow-up). An app version from before
 * predefined replies sends only `body`; it gets this message.
 */
export const replyMessageSchema = z.object({
  messageId: templateId("Choose a reply from the list. If there is no list, update the OwnerPing app."),
});

export type StartConversationInput = z.infer<typeof startConversationSchema>;
export type ReplyMessageInput = z.infer<typeof replyMessageSchema>;
