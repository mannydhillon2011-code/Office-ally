"use client";

import { useEffect, useState } from "react";

type MeetingInfo = {
  id: string;
  status: "PENDING" | "CONFIRMED" | "CANCELLED";
  startsAt: string | null;
  durationMin: number;
  contactName: string;
  hostName: string;
};

export function BookingClient({ token }: { token: string }) {
  const [meeting, setMeeting] = useState<MeetingInfo | null>(null);
  const [slots, setSlots] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/book/${token}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error ?? "Not found");
        return r.json();
      })
      .then((data) => {
        setMeeting(data.meeting);
        setSlots(data.slots);
        if (data.meeting.status === "CONFIRMED") setConfirmed(data.meeting.startsAt);
      })
      .catch((e) => setError(e.message));
  }, [token]);

  async function book(slot: string) {
    setBooking(slot);
    setError(null);
    const res = await fetch(`/api/book/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ startsAt: slot }),
    });
    const data = await res.json();
    setBooking(null);
    if (!res.ok) {
      setError(data.error ?? "Failed to book.");
      return;
    }
    setConfirmed(slot);
  }

  if (error && !meeting) {
    return <div className="mx-auto max-w-lg px-6 py-16 text-center text-sm text-neutral-500">{error}</div>;
  }
  if (!meeting) {
    return <div className="mx-auto max-w-lg px-6 py-16 text-center text-sm text-neutral-500">Loading…</div>;
  }

  if (confirmed) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-semibold">You&apos;re booked!</h1>
        <p className="mt-2 text-neutral-600">
          {new Date(confirmed).toLocaleString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}{" "}
          with {meeting.hostName}
        </p>
      </div>
    );
  }

  const byDay = new Map<string, string[]>();
  for (const slot of slots) {
    const day = new Date(slot).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    byDay.set(day, [...(byDay.get(day) ?? []), slot]);
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-16">
      <h1 className="text-2xl font-semibold">Book time with {meeting.hostName}</h1>
      <p className="mt-1 text-sm text-neutral-500">{meeting.durationMin}-minute meeting</p>

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

      <div className="mt-8 space-y-6">
        {[...byDay.entries()].map(([day, daySlots]) => (
          <div key={day}>
            <h2 className="text-sm font-medium text-neutral-700">{day}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {daySlots.map((slot) => (
                <button
                  key={slot}
                  onClick={() => book(slot)}
                  disabled={booking !== null}
                  className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-50"
                >
                  {new Date(slot).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                </button>
              ))}
            </div>
          </div>
        ))}
        {slots.length === 0 && (
          <p className="text-sm text-neutral-500">No open times right now — check back soon.</p>
        )}
      </div>
    </div>
  );
}
