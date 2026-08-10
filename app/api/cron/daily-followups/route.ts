import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateFollowUp } from "@/lib/followup-template";

/**
 * Runs once a day (wire up via Vercel Cron, an external scheduler, or the
 * `send_later`/Routines mechanism) to prepare next-day follow-up drafts for
 * contacts met yesterday that don't have one yet. Drafts always land as
 * DRAFT — a human still approves before anything is emailed, which is what
 * keeps this safe to sell and keeps senders off spam blocklists.
 */
export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  const secret = process.env.CRON_SECRET;
  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startOfYesterday = new Date();
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  startOfYesterday.setHours(0, 0, 0, 0);
  const endOfYesterday = new Date(startOfYesterday);
  endOfYesterday.setHours(23, 59, 59, 999);

  const contacts = await prisma.contact.findMany({
    where: { metOn: { gte: startOfYesterday, lte: endOfYesterday } },
    include: { followUps: true, user: true },
  });

  let created = 0;
  for (const contact of contacts) {
    if (contact.followUps.length > 0) continue;

    const { subject, body } = generateFollowUp({
      contactName: contact.name,
      contactCompany: contact.company,
      metAt: contact.metAt,
      notes: contact.notes,
      senderName: contact.user.senderName || contact.user.name,
    });

    await prisma.followUp.create({
      data: { contactId: contact.id, subject, body, scheduledFor: new Date() },
    });
    created += 1;
  }

  return NextResponse.json({ checked: contacts.length, drafted: created });
}
