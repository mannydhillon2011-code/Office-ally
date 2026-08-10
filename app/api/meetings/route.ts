import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { contactId } = (await req.json().catch(() => ({}))) as { contactId?: string };
  if (!contactId) return NextResponse.json({ error: "contactId is required" }, { status: 400 });

  const contact = await prisma.contact.findUnique({ where: { id: contactId } });
  if (!contact || contact.userId !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const meeting = await prisma.meeting.create({
    data: { userId: session.user.id, contactId },
  });

  return NextResponse.json({ meeting });
}
