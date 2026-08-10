import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  senderName: z.string().optional(),
  senderTitle: z.string().optional(),
  smtpHost: z.string().optional(),
  smtpPort: z.coerce.number().int().optional(),
  smtpUser: z.string().optional(),
  smtpPass: z.string().optional(),
  smtpFrom: z.string().optional(),
  availability: z
    .object({
      days: z.array(z.number()),
      startHour: z.number(),
      endHour: z.number(),
      meetingLengthMin: z.number(),
    })
    .optional(),
});

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { passwordHash, ...safeUser } = user;
  void passwordHash;
  return NextResponse.json({ user: safeUser });
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const { availability, ...rest } = parsed.data;

  const user = await prisma.user.update({
    where: { id: session.user.id },
    data: {
      ...rest,
      ...(availability ? { availability: JSON.stringify(availability) } : {}),
    },
  });

  const { passwordHash, ...safeUser } = user;
  void passwordHash;
  return NextResponse.json({ user: safeUser });
}
