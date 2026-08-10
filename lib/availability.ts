export type Availability = {
  days: number[]; // 0=Sun ... 6=Sat
  startHour: number;
  endHour: number;
  meetingLengthMin: number;
};

export const DEFAULT_AVAILABILITY: Availability = {
  days: [1, 2, 3, 4, 5],
  startHour: 9,
  endHour: 17,
  meetingLengthMin: 30,
};

export function parseAvailability(raw: string | null | undefined): Availability {
  if (!raw) return DEFAULT_AVAILABILITY;
  try {
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_AVAILABILITY, ...parsed };
  } catch {
    return DEFAULT_AVAILABILITY;
  }
}

/** Generates open slot start times for the next `daysAhead` days, excluding already-booked times. */
export function generateSlots(
  availability: Availability,
  daysAhead: number,
  bookedStarts: Date[]
): Date[] {
  const slots: Date[] = [];
  const booked = new Set(bookedStarts.map((d) => d.getTime()));
  const now = new Date();

  for (let dayOffset = 1; dayOffset <= daysAhead; dayOffset++) {
    const day = new Date(now);
    day.setDate(day.getDate() + dayOffset);
    day.setHours(0, 0, 0, 0);

    if (!availability.days.includes(day.getDay())) continue;

    for (
      let minutes = availability.startHour * 60;
      minutes + availability.meetingLengthMin <= availability.endHour * 60;
      minutes += availability.meetingLengthMin
    ) {
      const slot = new Date(day);
      slot.setMinutes(minutes);
      if (slot.getTime() < now.getTime()) continue;
      if (booked.has(slot.getTime())) continue;
      slots.push(slot);
    }
  }

  return slots;
}
