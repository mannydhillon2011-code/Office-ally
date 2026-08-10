import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mailer";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { followUpId, bookingLink } = (await req.json().catch(() => ({}))) as {
    followUpId?: string;
    bookingLink?: string;
  };

  const contact = await prisma.contact.findUnique({ where: { id } });
  if (!contact || contact.userId !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!contact.email) {
    return NextResponse.json({ error: "This contact has no email address on file." }, { status: 400 });
  }

  const followUp = followUpId
    ? await prisma.followUp.findUnique({ where: { id: followUpId } })
    : await prisma.followUp.findFirst({ where: { contactId: id }, orderBy: { createdAt: "desc" } });

  if (!followUp || followUp.contactId !== id) {
    return NextResponse.json({ error: "No draft found" }, { status: 404 });
  }
  if (followUp.status !== "APPROVED") {
    return NextResponse.json(
      { error: "Approve the draft before sending — review it first." },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  const bodyWithLink = followUp.body
    .replace("{{BOOKING_LINK}}", bookingLink || "")
    .replace("{{SENDER_NAME}}", user?.senderName || user?.name || "");

  try {
    await sendEmail(
      {
        smtpHost: user?.smtpHost ?? null,
        smtpPort: user?.smtpPort ?? null,
        smtpUser: user?.smtpUser ?? null,
        smtpPass: user?.smtpPass ?? null,
        smtpFrom: user?.smtpFrom ?? null,
      },
      { to: contact.email, subject: followUp.subject, text: bodyWithLink }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send email";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const updated = await prisma.followUp.update({
    where: { id: followUp.id },
    data: { status: "SENT", sentAt: new Date() },
  });

  return NextResponse.json({ followUp: updated });
}
