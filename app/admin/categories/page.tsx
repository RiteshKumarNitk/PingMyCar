import Link from "next/link";
import type { CategoryUse } from "@prisma/client";
import { TriangleAlert } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { CategoryIcon } from "@/components/templates/CategoryIcon";
import { PriorityBadge } from "@/components/templates/PriorityBadge";
import { CategoryForm, EMPTY_CATEGORY } from "@/components/admin/templates/CategoryForm";
import { EnabledToggle, MoveButtons } from "@/components/admin/templates/TemplateControls";
import { moveCategory, setCategoryEnabled } from "@/lib/admin/templateActions";
import { SWITCH_LABELS, USE_LABELS } from "@/lib/templates/rules";

export const metadata = { title: "Categories — Admin" };

const USES: CategoryUse[] = ["CONTACT", "OWNER_REPLY", "VISITOR_REPLY"];

const USE_HELP: Record<CategoryUse, string> = {
  CONTACT: "What a visitor chooses on a vehicle's QR page. The owner gets an alert.",
  OWNER_REPLY: "What owners can answer, on the website and in the app.",
  VISITOR_REPLY: "What a visitor can send after the first message.",
};

const NOTHING_ACTIVE: Record<CategoryUse, string> = {
  CONTACT: "No category has an active message: visitors can't contact any owner.",
  OWNER_REPLY: "No active reply: owners can't answer visitors.",
  VISITOR_REPLY: "No active follow-up: visitors can't answer owners.",
};

/**
 * Every category and how many of its messages are on, grouped by where they
 * are offered. Deleted ones are hidden (they stay in the database for history).
 */
export default async function AdminCategoriesPage() {
  await requirePermission("TEMPLATE_MANAGE");

  const categories = await prisma.notificationCategory.findMany({
    where: { deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { templates: { where: { deletedAt: null }, select: { enabled: true } } },
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Messages"
        title="Categories"
        description="Nobody types messages: visitors and owners choose from these. Changes apply right away, on the website and in the app."
      />

      {USES.map((use) => {
        const rows = categories.filter((c) => c.use === use);
        const anyActive = rows.some((c) => c.enabled && c.templates.some((t) => t.enabled));
        return (
          <section key={use} aria-labelledby={`use-${use}`} className="space-y-3">
            <div>
              <h2 id={`use-${use}`} className="section-title">
                {USE_LABELS[use]}
              </h2>
              <p className="supporting mt-1">{USE_HELP[use]}</p>
            </div>

            {!anyActive && (
              <p role="alert" className="flex items-start gap-2 rounded-lg bg-warning-bg px-3 py-2.5 text-sm text-warning">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {NOTHING_ACTIVE[use]}
              </p>
            )}

            {rows.length > 0 && (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {rows.map((c, i) => {
                  const on = c.templates.filter((t) => t.enabled).length;
                  return (
                    <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                      <MoveButtons
                        label={c.name}
                        first={i === 0}
                        last={i === rows.length - 1}
                        moveUp={moveCategory.bind(null, c.id, "up")}
                        moveDown={moveCategory.bind(null, c.id, "down")}
                      />
                      <CategoryIcon icon={c.icon} color={c.color} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          <Link href={`/admin/categories/${c.id}`} className="hover:text-primary hover:underline">
                            {c.name}
                          </Link>
                          <PriorityBadge priority={c.priority} />
                        </p>
                        <p className="meta mt-0.5">
                          {on} of {c.templates.length} messages on
                          {use === "CONTACT" && ` · ${SWITCH_LABELS[c.ownerSwitch]}`}
                          {c.description && ` · ${c.description}`}
                        </p>
                      </div>
                      {!c.enabled && <Badge variant="secondary">Hidden</Badge>}
                      <EnabledToggle label={c.name} enabled={c.enabled} setEnabled={setCategoryEnabled.bind(null, c.id)} />
                      <Link
                        href={`/admin/categories/${c.id}`}
                        className="rounded-md px-2 py-1 text-sm font-medium text-primary hover:underline"
                      >
                        Edit<span className="sr-only"> {c.name}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}

      <section aria-labelledby="new-category" className="rounded-xl border border-border bg-card p-5">
        <h2 id="new-category" className="section-title">
          New category
        </h2>
        <p className="supporting mt-1">Add its messages on the next screen.</p>
        <div className="mt-4">
          <CategoryForm initial={EMPTY_CATEGORY} />
        </div>
      </section>
    </div>
  );
}
