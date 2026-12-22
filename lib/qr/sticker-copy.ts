/**
 * Sticker wording, in one place for every web sticker design and the A4
 * print sheet. The Flutter app mirrors these strings in
 * mobile/lib/ui/stickers/sticker_designs.dart (StickerCopy): change both.
 *
 * Why this wording: a passer-by has about two seconds. The headline names
 * their need ("NEED THE OWNER?"), the call to action says what scanning does
 * ("SCAN TO MESSAGE"), and the small print answers the two worries people
 * have about a QR on a car: privacy, and fake-payment QR scams.
 *
 * Changing wording never changes the QR itself, so printed stickers keep
 * working.
 */
export const STICKER_COPY = {
  /** Two-line headline for the square, wide and A4 designs. */
  headline1: "NEED THE",
  headline2: "OWNER?",
  /** One-line headline for the round and arrow badges. */
  headline: "NEED THE OWNER?",
  cta: "SCAN TO MESSAGE",
  /** Trust line under the call to action (square, wide). */
  trust: "No app, no login, no payment.",
  privacy: "Your number stays private",
  /** Fits the narrow bottom of the round badges. */
  privacyShort: "Number private · No payment",
  /** License-plate design. */
  plateTitle: "SCAN ME",
  plateSub: "Need the owner? Scan to message.",
} as const;
