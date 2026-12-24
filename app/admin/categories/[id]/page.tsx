import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CategoryForm } from "@/components/admin/templates/CategoryForm";
import { DeleteButton, EnabledToggle, MoveButtons, TemplateForm } from "@/components/admin/templates/TemplateControls";
import { MessagePreview } from "@/components/admin/templates/MessagePreview";
import { deleteCategory, deleteTemplate, moveTemplate, setTemplateEnabled } from "@/lib/admin/templateActions";
import { effectivePriority, USE_LABELS } from "@/lib/templates/rules";
import { isIconKey } from "@/lib/templates/icons";

export const metadata = { title: "Category — Admin" };

/** One category: its settings, its messages (edit, order, on/off, cooldown) and a phone preview. */
export default async function AdminCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("TEMPLATE_MANAGE");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const category = await prisma.notificationCategory.findFirst({
    where: { id, deletedAt: null },
    include: {
      templates: { where: { deletedAt: null }, orderBy: [{ sortOrder: "asc" }, { text: "asc" }] },
      _count: { select: { conversations: true } },
    },
  });
  if (!category) notFound();

  const contact = category.use === "CONTACT";
  const active = category.templates
    .filter((t) => t.enabled)
    .map((t) => ({ id: t.id, text: t.text, priority: effectivePriority(t, category) }));

  return (
    <div className="space-y-8">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin/categories">
          <ArrowLeft className="h-4 w-4" aria-hidden /> All categories
        </Link>
      </Button>

      <PageHeader
        eyebrow={USE_LABELS[category.use]}
        title={category.name}
        description={`${category.templates.length} messages · used by ${category._count.conversations} conversations`}
        action={
          <DeleteButton
            label="Delete category"
            confirmText="Delete it and its messages? Past conversations keep their text."
            remove={deleteCategory.bind(null, category.id)}
            redirectTo="/admin/categories"
          />
        }
      />

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-8">
          <section aria-labelledby="settings" className="rounded-xl border border-border bg-card p-5">
            <h2 id="settings" className="section-title">
              Settings
            </h2>
            <div className="mt-4">
              <CategoryForm
                categoryId={category.id}
                initial={{
                  use: category.use,
                  name: category.name,
                  description: category.description ?? "",
                  icon: isIconKey(category.icon) ? category.icon : "message",
                  color: category.color,
                  priority: category.priority,
                  ownerSwitch: category.ownerSwitch,
                  reasonCode: category.reasonCode,
                  enabled: category.enabled,
                }}
              />
            </div>
          </section>

          <section aria-labelledby="messages" className="rounded-xl border border-border bg-card p-5">
            <h2 id="messages" className="section-title">
              Messages
            </h2>
            <p className="supporting mt-1">
              The cooldown stops the same message going to the same {contact ? "vehicle" : "conversation"} again too soon
              (always at least a minute). Editing a message changes future sends only.
            </p>
            {category.templates.length === 0 && <p className="supporting mt-4">No messages yet. Add the first one below.</p>}
            <ol className="mt-4 space-y-4">
              {category.templates.map((t, i) => (
                <li key={t.id} className="rounded-lg border border-border p-3.5">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <MoveButtons
                      label={`message ${i + 1}`}
                      first={i === 0}
                      last={i === category.templates.length - 1}
                      moveUp={moveTemplate.bind(null, t.id, "up")}
                      moveDown={moveTemplate.bind(null, t.id, "down")}
                    />
                    <span className="meta">Message {i + 1}</span>
                    {!t.enabled && <Badge variant="secondary">Off</Badge>}
                    <span className="ml-auto flex items-center gap-2">
                      <EnabledToggle label={`Message ${i + 1}`} enabled={t.enabled} setEnabled={setTemplateEnabled.bind(null, t.id)} />
                      <DeleteButton label="Delete" confirmText="Delete this message?" remove={deleteTemplate.bind(null, t.id)} />
                    </span>
                  </div>
                  <TemplateForm
                    categoryId={category.id}
                    templateId={t.id}
                    initial={{ text: t.text, priority: t.priority, cooldownMinutes: t.cooldownMinutes, enabled: t.enabled }}
                    showPriority={contact}
                    categoryPriority={category.priority}
                  />
                </li>
              ))}
            </ol>
            <div className="mt-6 border-t border-border pt-5">
              <h3 className="text-sm font-semibold">Add a message</h3>
              <div className="mt-3">
                <TemplateForm
                  categoryId={category.id}
                  initial={{ text: "", priority: null, cooldownMinutes: contact ? 5 : 0, enabled: true }}
                  showPriority={contact}
                  categoryPriority={category.priority}
                />
              </div>
            </div>
          </section>
        </div>

        <section aria-labelledby="preview" className="space-y-3">
          <h2 id="preview" className="section-title">
            Preview on a phone
          </h2>
          {!category.enabled && <p className="supporting">This category is off, so nobody sees it right now.</p>}
          <MessagePreview use={category.use} category={category} messages={active} />
        </section>
      </div>
    </div>
  );
}
