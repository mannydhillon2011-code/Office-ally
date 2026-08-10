import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const statusLabel: Record<string, string> = {
  DRAFT: "Draft ready to review",
  APPROVED: "Approved — not sent yet",
  SENT: "Sent",
  SKIPPED: "Skipped",
};

const statusColor: Record<string, string> = {
  DRAFT: "bg-amber-100 text-amber-800",
  APPROVED: "bg-blue-100 text-blue-800",
  SENT: "bg-green-100 text-green-800",
  SKIPPED: "bg-neutral-100 text-neutral-600",
};

export default async function ContactsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const contacts = await prisma.contact.findMany({
    where: { userId: session.user.id },
    include: { followUps: { orderBy: { createdAt: "desc" }, take: 1 } },
    orderBy: { metOn: "desc" },
  });

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Contacts</h1>
        <Link
          href="/contacts/new"
          className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white hover:bg-neutral-700"
        >
          + Add contact
        </Link>
      </div>

      {contacts.length === 0 ? (
        <div className="mt-10 rounded-md border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">
          No contacts yet.{" "}
          <Link href="/contacts/new" className="underline">
            Add the first person you met
          </Link>
          .
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-neutral-200 rounded-md border border-neutral-200">
          {contacts.map((c) => {
            const status = c.followUps[0]?.status ?? "DRAFT";
            return (
              <li key={c.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <Link href={`/contacts/${c.id}`} className="font-medium hover:underline">
                    {c.name}
                  </Link>
                  <p className="text-xs text-neutral-500">
                    {[c.company, c.metAt].filter(Boolean).join(" · ") || "—"} · met{" "}
                    {new Date(c.metOn).toLocaleDateString()}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusColor[status]}`}>
                  {statusLabel[status]}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
