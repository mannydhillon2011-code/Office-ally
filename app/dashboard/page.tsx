import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const contacts = await prisma.contact.findMany({
    where: { userId: session.user.id },
    include: { followUps: { orderBy: { createdAt: "desc" }, take: 1 } },
    orderBy: { metOn: "desc" },
  });

  const needsReview = contacts.filter((c) => c.followUps[0]?.status === "DRAFT");
  const readyToSend = contacts.filter((c) => c.followUps[0]?.status === "APPROVED");
  const sent = contacts.filter((c) => c.followUps[0]?.status === "SENT");

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <Link
          href="/contacts/new"
          className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white hover:bg-neutral-700"
        >
          + Add contact
        </Link>
      </div>

      <div className="mt-8 grid grid-cols-3 gap-4">
        <Stat label="Awaiting your review" value={needsReview.length} />
        <Stat label="Approved, ready to send" value={readyToSend.length} />
        <Stat label="Sent" value={sent.length} />
      </div>

      <div className="mt-10">
        <h2 className="text-sm font-medium text-neutral-500">Needs your review</h2>
        {needsReview.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-400">Nothing waiting on you right now.</p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-200 rounded-md border border-neutral-200">
            {needsReview.map((c) => (
              <li key={c.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <Link href={`/contacts/${c.id}`} className="font-medium hover:underline">
                    {c.name}
                  </Link>
                  <p className="text-xs text-neutral-500">
                    {c.company || "—"} · met {new Date(c.metOn).toLocaleDateString()}
                  </p>
                </div>
                <Link
                  href={`/contacts/${c.id}`}
                  className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs hover:bg-neutral-50"
                >
                  Review draft
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {contacts.length === 0 && (
        <div className="mt-10 rounded-md border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">
          Add the people you met and NetworkNext will draft a next-day follow-up automatically.
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-neutral-200 p-4">
      <p className="text-2xl font-semibold">{value}</p>
      <p className="text-xs text-neutral-500">{label}</p>
    </div>
  );
}
