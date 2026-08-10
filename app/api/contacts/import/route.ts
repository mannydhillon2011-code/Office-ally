import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateFollowUp } from "@/lib/followup-template";

/**
 * Accepts pasted, comma-separated lines: Name, Company, Email, Met At
 * Only Name is required per line.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  if (!text || !text.trim()) {
    return NextResponse.json({ error: "Paste at least one line" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  let created = 0;
  const metOn = new Date();
  const scheduledFor = new Date(metOn);
  scheduledFor.setDate(scheduledFor.getDate() + 1);

  for (const line of lines) {
    const [name, company, email, metAt] = line.split(",").map((p) => p?.trim() || "");
    if (!name) continue;

    const contact = await prisma.contact.create({
      data: {
        userId: session.user.id,
        name,
        company: company || null,
        email: email || null,
        metAt: metAt || null,
        metOn,
      },
    });

    const { subject, body } = generateFollowUp({
      contactName: contact.name,
      contactCompany: contact.company,
      metAt: contact.metAt,
      senderName: user?.senderName || user?.name,
    });

    await prisma.followUp.create({
      data: { contactId: contact.id, subject, body, scheduledFor },
    });

    created += 1;
  }

  return NextResponse.json({ created });
}
