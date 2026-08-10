import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ContactDetail } from "@/components/ContactDetail";

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const { id } = await params;
  const contact = await prisma.contact.findUnique({
    where: { id },
    include: {
      followUps: { orderBy: { createdAt: "desc" } },
      meetings: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!contact || contact.userId !== session.user.id) notFound();

  return (
    <ContactDetail
      contact={{
        id: contact.id,
        name: contact.name,
        email: contact.email,
        company: contact.company,
        metAt: contact.metAt,
        metOn: contact.metOn.toISOString(),
        notes: contact.notes,
      }}
      followUps={contact.followUps.map((f) => ({
        id: f.id,
        subject: f.subject,
        body: f.body,
        status: f.status,
        createdAt: f.createdAt.toISOString(),
      }))}
      meetings={contact.meetings.map((m) => ({
        id: m.id,
        bookingToken: m.bookingToken,
        status: m.status,
        startsAt: m.startsAt ? m.startsAt.toISOString() : null,
      }))}
    />
  );
}
