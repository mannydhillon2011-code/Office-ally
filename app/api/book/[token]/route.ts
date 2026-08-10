import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateSlots, parseAvailability } from "@/lib/availability";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const meeting = await prisma.meeting.findUnique({
    where: { bookingToken: token },
    include: { contact: true, user: true },
  });
  if (!meeting) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const otherMeetings = await prisma.meeting.findMany({
    where: { userId: meeting.userId, status: { not: "CANCELLED" }, startsAt: { not: null } },
  });

  const availability = parseAvailability(meeting.user.availability);
  const slots = generateSlots(
    availability,
    14,
    otherMeetings.map((m) => m.startsAt!).filter(Boolean)
  );

  return NextResponse.json({
    meeting: {
      id: meeting.id,
      status: meeting.status,
      startsAt: meeting.startsAt,
      durationMin: meeting.durationMin,
      contactName: meeting.contact.name,
      hostName: meeting.user.senderName || meeting.user.name,
    },
    slots,
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { startsAt } = (await req.json().catch(() => ({}))) as { startsAt?: string };
  if (!startsAt) return NextResponse.json({ error: "startsAt is required" }, { status: 400 });

  const meeting = await prisma.meeting.findUnique({ where: { bookingToken: token } });
  if (!meeting) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const conflict = await prisma.meeting.findFirst({
    where: {
      userId: meeting.userId,
      status: { not: "CANCELLED" },
      startsAt: new Date(startsAt),
    },
  });
  if (conflict) {
    return NextResponse.json({ error: "That time was just booked — pick another." }, { status: 409 });
  }

  const updated = await prisma.meeting.update({
    where: { bookingToken: token },
    data: { startsAt: new Date(startsAt), status: "CONFIRMED" },
  });

  return NextResponse.json({ meeting: updated });
}
