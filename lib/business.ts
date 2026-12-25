import details from "@/config/business.json";

/**
 * Business and legal details for every page, the footer and the app.
 *
 * The values live in config/business.json (one file, also turned into the
 * app's mobile/lib/core/business.dart by scripts/sync-business-details.mjs).
 * Change them there, never inline in a page.
 */
export const business = details;

export type Business = typeof details;

type Address = Business["operator"]["address"];
const formatAddress = (a: Address) => `${a.line1}, ${a.line2}, ${a.city}, ${a.state} ${a.postalCode}, ${a.country}`;

/** Office and postal address: "18-19-A Pawan General Store, Kartarpura Rd, Jaipur, Rajasthan 302006, India" */
export function postalAddress(b: Business = business): string {
  return formatAddress(b.operator.address);
}

/** The company's registered office, as on its certificate of incorporation. */
export function registeredOffice(b: Business = business): string {
  return formatAddress(b.operator.registeredOffice);
}

export const mailto = (email: string) => `mailto:${email}`;
export const tel = (b: Business = business) => `tel:${b.contact.phoneE164}`;

/** "24 December 2026" — the policies' effective date, in Indian English. */
export function effectiveDateLabel(b: Business = business): string {
  return new Date(`${b.legal.effectiveDate}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Public website pages the app and the store listing link to. */
export const legalPaths = {
  privacy: "/privacy-policy",
  terms: "/terms",
  refunds: "/refund-policy",
  shipping: "/shipping-policy",
  cookies: "/cookie-policy",
  contact: "/contact",
  deleteAccount: "/delete-account",
} as const;
