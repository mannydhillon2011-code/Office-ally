"use client";

import { useEffect, useState } from "react";

type UserSettings = {
  senderName: string | null;
  senderTitle: string | null;
  smtpHost: string | null;
  smtpPort: number | null;
  smtpUser: string | null;
  smtpPass: string | null;
  smtpFrom: string | null;
  availability: string | null;
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function SettingsPage() {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [startHour, setStartHour] = useState(9);
  const [endHour, setEndHour] = useState(17);
  const [meetingLengthMin, setMeetingLengthMin] = useState(30);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        setSettings(data.user);
        if (data.user.availability) {
          try {
            const a = JSON.parse(data.user.availability);
            setDays(a.days ?? days);
            setStartHour(a.startHour ?? startHour);
            setEndHour(a.endHour ?? endHour);
            setMeetingLengthMin(a.meetingLengthMin ?? meetingLengthMin);
          } catch {}
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!settings) return <div className="mx-auto max-w-xl px-6 py-10 text-sm text-neutral-500">Loading…</div>;

  function toggleDay(d: number) {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...settings,
        availability: { days, startHour, endHour, meetingLengthMin },
      }),
    });
    setSaved(true);
  }

  return (
    <div className="mx-auto max-w-xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <form onSubmit={handleSubmit} className="mt-8 space-y-8">
        <section>
          <h2 className="text-sm font-medium text-neutral-700">Your identity</h2>
          <p className="text-xs text-neutral-500">Used to sign follow-up emails.</p>
          <div className="mt-3 space-y-3">
            <Field
              label="Name"
              value={settings.senderName ?? ""}
              onChange={(v) => setSettings({ ...settings, senderName: v })}
            />
            <Field
              label="Title"
              value={settings.senderTitle ?? ""}
              onChange={(v) => setSettings({ ...settings, senderTitle: v })}
            />
          </div>
        </section>

        <section>
          <h2 className="text-sm font-medium text-neutral-700">Email sending (SMTP)</h2>
          <p className="text-xs text-neutral-500">
            Used to send approved follow-ups. Works with Gmail app passwords, SendGrid, or any SMTP provider.
          </p>
          <div className="mt-3 space-y-3">
            <Field
              label="SMTP host"
              value={settings.smtpHost ?? ""}
              onChange={(v) => setSettings({ ...settings, smtpHost: v })}
            />
            <Field
              label="SMTP port"
              value={String(settings.smtpPort ?? "")}
              onChange={(v) => setSettings({ ...settings, smtpPort: v ? Number(v) : null })}
            />
            <Field
              label="SMTP username"
              value={settings.smtpUser ?? ""}
              onChange={(v) => setSettings({ ...settings, smtpUser: v })}
            />
            <Field
              label="SMTP password"
              type="password"
              value={settings.smtpPass ?? ""}
              onChange={(v) => setSettings({ ...settings, smtpPass: v })}
            />
            <Field
              label="From address"
              value={settings.smtpFrom ?? ""}
              onChange={(v) => setSettings({ ...settings, smtpFrom: v })}
            />
          </div>
        </section>

        <section>
          <h2 className="text-sm font-medium text-neutral-700">Meeting availability</h2>
          <p className="text-xs text-neutral-500">Contacts can book a slot within these hours.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DAY_LABELS.map((label, i) => (
              <button
                type="button"
                key={label}
                onClick={() => toggleDay(i)}
                className={`rounded-md px-2.5 py-1 text-xs ${
                  days.includes(i) ? "bg-neutral-900 text-white" : "border border-neutral-300"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <Field label="Start hour" value={String(startHour)} onChange={(v) => setStartHour(Number(v))} />
            <Field label="End hour" value={String(endHour)} onChange={(v) => setEndHour(Number(v))} />
            <Field
              label="Length (min)"
              value={String(meetingLengthMin)}
              onChange={(v) => setMeetingLengthMin(Number(v))}
            />
          </div>
        </section>

        {saved && <p className="text-sm text-green-700">Saved.</p>}
        <button
          type="submit"
          className="w-full rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-700"
        >
          Save settings
        </button>
      </form>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-neutral-700">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
      />
    </div>
  );
}
