/**
 * U-06: first focusable element on the page; jumps keyboard and screen-reader
 * users past the header/navigation. Pair with `<main id="main" tabIndex={-1}>`.
 */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-raised focus:ring-2 focus:ring-ring"
    >
      Skip to main content
    </a>
  );
}
