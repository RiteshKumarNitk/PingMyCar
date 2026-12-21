import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Builds `?a=1&b=2` from defined, non-empty params (page 1 omitted). */
export function adminQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    if (key === "page" && Number(value) <= 1) continue;
    qs.set(key, String(value));
  }
  const s = qs.toString();
  return s ? `?${s}` : "";
}

/**
 * Previous/Next pager for offset-paginated admin lists (PF-08). Filters in
 * `params` are carried across pages.
 */
export function AdminPager({
  basePath,
  page,
  totalPages,
  params = {},
}: {
  basePath: string;
  page: number;
  totalPages: number;
  params?: Record<string, string | undefined>;
}) {
  if (totalPages <= 1 && page <= 1) return null;
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between">
      <p className="text-sm text-muted-foreground">
        Page {page} of {totalPages}
      </p>
      <div className="flex gap-2">
        {page > 1 && (
          <Button asChild variant="outline" size="sm">
            <Link href={`${basePath}${adminQuery({ ...params, page: page - 1 })}`}>Previous</Link>
          </Button>
        )}
        {page < totalPages && (
          <Button asChild variant="outline" size="sm">
            <Link href={`${basePath}${adminQuery({ ...params, page: page + 1 })}`}>Next</Link>
          </Button>
        )}
      </div>
    </nav>
  );
}

/** Single-field GET search form used by the admin lists. */
export function AdminSearchForm({
  action,
  q,
  placeholder,
  hidden = {},
}: {
  action: string;
  q?: string;
  placeholder: string;
  hidden?: Record<string, string | undefined>;
}) {
  return (
    <form method="get" action={action} role="search" className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-3">
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <label className="flex min-w-55 flex-1 flex-col gap-1 text-xs text-muted-foreground">
        Search
        <input
          name="q"
          type="search"
          defaultValue={q ?? ""}
          placeholder={placeholder}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
        />
      </label>
      <Button type="submit" size="sm">
        Search
      </Button>
      {q && (
        <Button asChild variant="ghost" size="sm">
          <Link href={`${action}${adminQuery(hidden)}`}>Clear</Link>
        </Button>
      )}
    </form>
  );
}

/** Normalised `q` search param: trimmed, capped, undefined when blank. */
export function parseSearch(raw: string | string[] | undefined): string | undefined {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 100);
  return value ? value : undefined;
}
