import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Users } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { AdminPager, AdminSearchForm, parseSearch } from "@/components/admin/AdminPager";
import { parsePage } from "@/lib/api/pagination";

export const metadata = { title: "Owners — Admin" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGE_SIZE = 50;

function fmt(d: Date) {
  return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Every registered account (PF-08/U-03): searchable by name or email and
 * paginated, instead of a silent cut-off at the 200 newest.
 */
export default async function AdminUsersPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePermission("USER_READ");
  const params = await searchParams;
  const q = parseSearch(params.q);
  const page = parsePage(params.page);

  const where: Prisma.UserWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        adminRole: true,
        suspendedAt: true,
        createdAt: true,
        _count: { select: { vehicles: true, devices: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="Owners"
        description={`${total.toLocaleString()} ${q ? "matching" : "registered"} account${total === 1 ? "" : "s"}. ${PAGE_SIZE} per page.`}
      />

      <AdminSearchForm action="/admin/users" q={q} placeholder="Name or email" />

      {users.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-12 text-center">
          <Users className="h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {q ? "No accounts match this search." : "No accounts yet."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Owner</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Vehicles</th>
                <th className="px-4 py-3 font-medium">Devices</th>
                <th className="px-4 py-3 font-medium">Joined</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`/admin/users/${user.id}`} className="font-medium text-primary hover:underline">
                      {user.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    {user.suspendedAt ? <Badge variant="danger">Suspended</Badge> : <Badge variant="outline">Active</Badge>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="secondary">{user.adminRole}</Badge>
                  </td>
                  <td className="px-4 py-3">{user._count.vehicles}</td>
                  <td className="px-4 py-3">{user._count.devices}</td>
                  <td className="px-4 py-3 text-muted-foreground">{fmt(user.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminPager basePath="/admin/users" page={page} totalPages={totalPages} params={{ q }} />
    </div>
  );
}
