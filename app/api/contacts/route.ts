import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateFollowUp } from "@/lib/followup-template";

const createSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional().or(z.literal("")).optional(),
  company: z.string().optional(),
  title: z.string().optional(),
  metAt: z.string().optional(),
  metOn: z.string().optional(),
  notes: z.string().optional(),
  linkedinUrl: z.string().optional(),
});

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const contacts = await prisma.contact.findMany({
    where: { userId: session.user.id },
    include: { followUps: { orderBy: { createdAt: "desc" }, take: 1 }, meetings: true },
    orderBy: { metOn: "desc" },
  });

  return NextResponse.json({ contacts });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  const data = parsed.data;
  const metOn = data.metOn ? new Date(data.metOn) : new Date();

  const contact = await prisma.contact.create({
    data: {
      userId: session.user.id,
      name: data.name,
      email: data.email || null,
      company: data.company || null,
      title: data.title || null,
      metAt: data.metAt || null,
      metOn,
      notes: data.notes || null,
      linkedinUrl: data.linkedinUrl || null,
    },
  });

  // Auto-prepare a next-day follow-up draft, held for approval before sending.
  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  const { subject, body } = generateFollowUp({
    contactName: contact.name,
    contactCompany: contact.company,
    metAt: contact.metAt,
    notes: contact.notes,
    senderName: user?.senderName || user?.name,
  });
  const scheduledFor = new Date(metOn);
  scheduledFor.setDate(scheduledFor.getDate() + 1);

  await prisma.followUp.create({
    data: { contactId: contact.id, subject, body, scheduledFor },
  });

  return NextResponse.json({ contact });
}
