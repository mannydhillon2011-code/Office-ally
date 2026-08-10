"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { linkedinSearchUrl } from "@/lib/linkedin";

type FollowUp = {
  id: string;
  subject: string;
  body: string;
  status: "DRAFT" | "APPROVED" | "SENT" | "SKIPPED";
  createdAt: string;
};

type Meeting = {
  id: string;
  bookingToken: string;
  status: "PENDING" | "CONFIRMED" | "CANCELLED";
  startsAt: string | null;
};

type Contact = {
  id: string;
  name: string;
  email: string | null;
  company: string | null;
  metAt: string | null;
  metOn: string;
  notes: string | null;
};

export function ContactDetail({
  contact,
  followUps,
  meetings,
}: {
  contact: Contact;
  followUps: FollowUp[];
  meetings: Meeting[];
}) {
  const router = useRouter();
  const latest = followUps[0];

  const [subject, setSubject] = useState(latest?.subject ?? "");
  const [body, setBody] = useState(latest?.body ?? "");
  const [status, setStatus] = useState(latest?.status ?? "DRAFT");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [bookingLink, setBookingLink] = useState<string | null>(
    meetings[0] ? `${typeof window !== "undefined" ? window.location.origin : ""}/book/${meetings[0].bookingToken}` : null
  );

  async function saveDraft() {
    if (!latest) return;
    setBusy("save");
    await fetch(`/api/followups/${latest.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, body }),
    });
    setBusy(null);
    setMessage("Draft saved.");
  }

  async function approveDraft() {
    if (!latest) return;
    setBusy("approve");
    await saveDraft();
    await fetch(`/api/followups/${latest.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "APPROVED" }),
    });
    setStatus("APPROVED");
    setBusy(null);
    setMessage("Approved — ready to send.");
  }

  async function regenerate() {
    setBusy("regenerate");
    const res = await fetch(`/api/contacts/${contact.id}/draft`, { method: "POST" });
    const data = await res.json();
    setSubject(data.followUp.subject);
    setBody(data.followUp.body);
    setStatus("DRAFT");
    setBusy(null);
    router.refresh();
  }

  async function createBookingLink() {
    setBusy("booking");
    const res = await fetch("/api/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactId: contact.id }),
    });
    const data = await res.json();
    setBookingLink(`${window.location.origin}/book/${data.meeting.bookingToken}`);
    setBusy(null);
  }

  async function sendEmail() {
    if (!latest) return;
    setBusy("send");
    setMessage(null);
    const res = await fetch(`/api/contacts/${contact.id}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ followUpId: latest.id, bookingLink: bookingLink ?? "" }),
    });
    const data = await res.json();
    setBusy(null);
    if (!res.ok) {
      setMessage(data.error ?? "Failed to send.");
      return;
    }
    setStatus("SENT");
    setMessage("Sent!");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{contact.name}</h1>
          <p className="text-sm text-neutral-500">
            {[contact.company, contact.metAt].filter(Boolean).join(" · ") || "—"} · met{" "}
            {new Date(contact.metOn).toLocaleDateString()}
          </p>
          {contact.notes && <p className="mt-2 text-sm text-neutral-600">{contact.notes}</p>}
        </div>
        <a
          href={linkedinSearchUrl(contact.name, contact.company)}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
        >
          Find on LinkedIn ↗
        </a>
      </div>

      <div className="mt-8 rounded-md border border-neutral-200 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Follow-up email</h2>
          <StatusPill status={status} />
        </div>

        {!latest ? (
          <p className="mt-3 text-sm text-neutral-500">No draft yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium"
            />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={10}
              className="w-full rounded-md border border-neutral-300 px-3 py-2 font-mono text-sm"
            />
            {!contact.email && (
              <p className="text-xs text-amber-600">
                No email on file for this contact — add one to be able to send.
              </p>
            )}
            {message && <p className="text-sm text-neutral-600">{message}</p>}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={saveDraft}
                disabled={busy !== null}
                className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-50"
              >
                Save
              </button>
              <button
                onClick={regenerate}
                disabled={busy !== null}
                className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-50"
              >
                Regenerate draft
              </button>
              {status === "DRAFT" && (
                <button
                  onClick={approveDraft}
                  disabled={busy !== null}
                  className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white hover:bg-neutral-700 disabled:opacity-50"
                >
                  Approve
                </button>
              )}
              {status === "APPROVED" && (
                <button
                  onClick={sendEmail}
                  disabled={busy !== null || !contact.email}
                  className="rounded-md bg-green-700 px-3 py-1.5 text-sm text-white hover:bg-green-800 disabled:opacity-50"
                >
                  Send email
                </button>
              )}
              {status === "SENT" && (
                <span className="rounded-md bg-green-50 px-3 py-1.5 text-sm text-green-700">
                  Sent ✓
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 rounded-md border border-neutral-200 p-5">
        <h2 className="font-medium">Meeting</h2>
        <p className="mt-1 text-sm text-neutral-500">
          Create a booking link and drop it into the follow-up email above (it replaces the{" "}
          <code>{"{{BOOKING_LINK}}"}</code> placeholder automatically).
        </p>
        {bookingLink ? (
          <div className="mt-3 flex items-center gap-2">
            <input
              readOnly
              value={bookingLink}
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
            />
            <button
              onClick={() => navigator.clipboard.writeText(bookingLink)}
              className="shrink-0 rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
            >
              Copy
            </button>
          </div>
        ) : (
          <button
            onClick={createBookingLink}
            disabled={busy !== null}
            className="mt-3 rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-50"
          >
            Create booking link
          </button>
        )}

        {meetings.some((m) => m.status === "CONFIRMED") && (
          <div className="mt-4 text-sm">
            {meetings
              .filter((m) => m.status === "CONFIRMED")
              .map((m) => (
                <p key={m.id} className="text-green-700">
                  Confirmed for {m.startsAt && new Date(m.startsAt).toLocaleString()}
                </p>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: FollowUp["status"] }) {
  const map: Record<FollowUp["status"], string> = {
    DRAFT: "bg-amber-100 text-amber-800",
    APPROVED: "bg-blue-100 text-blue-800",
    SENT: "bg-green-100 text-green-800",
    SKIPPED: "bg-neutral-100 text-neutral-600",
  };
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${map[status]}`}>{status}</span>;
}
