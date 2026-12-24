import { apiError } from "@/lib/api/http";
import { secondsUntil, waitText } from "@/lib/templates/rules";

/** The chosen message can't be sent (disabled, deleted, wrong category or use). */
export const templateUnavailable = () =>
  apiError(400, "That message isn't available any more. Please choose another one.", "TEMPLATE_UNAVAILABLE");

/** The same message was sent moments ago: say when it can be sent again. */
export function duplicateSend(retryAt: Date, who: "owner" | "visitor") {
  const seconds = secondsUntil(retryAt);
  const whom = who === "owner" ? "The owner" : "They";
  return apiError(
    409,
    `${whom} already got this message just now. You can send it again in ${waitText(seconds)}, or choose a different one.`,
    "DUPLICATE",
    { retryAfterSeconds: seconds }
  );
}
