import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateFollowUp } from "@/lib/followup-template";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const contact = await prisma.contact.findUnique({ where: { id } });
  if (!contact || contact.userId !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  const { subject, body } = generateFollowUp({
    contactName: contact.name,
    contactCompany: contact.company,
    metAt: contact.metAt,
    notes: contact.notes,
    senderName: user?.senderName || user?.name,
  });

  const scheduledFor = new Date();
  scheduledFor.setDate(scheduledFor.getDate() + 1);

  const followUp = await prisma.followUp.create({
    data: { contactId: contact.id, subject, body, scheduledFor },
  });

  return NextResponse.json({ followUp });
}
