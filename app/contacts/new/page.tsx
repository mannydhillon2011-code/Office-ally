"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function NewContactPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"single" | "paste">("single");

  const [form, setForm] = useState({
    name: "",
    company: "",
    email: "",
    metAt: "",
    notes: "",
  });
  const [pasted, setPasted] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSingleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await fetch("/api/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Something went wrong.");
      return;
    }
    const { contact } = await res.json();
    router.push(`/contacts/${contact.id}`);
  }

  async function handlePasteSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await fetch("/api/contacts/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: pasted }),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Something went wrong.");
      return;
    }
    router.push("/contacts");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-10">
      <h1 className="text-2xl font-semibold">Add contact</h1>
      <p className="mt-1 text-sm text-neutral-500">
        A personalized next-day follow-up draft is created automatically.
      </p>

      <div className="mt-6 flex gap-2 text-sm">
        <button
          onClick={() => setMode("single")}
          className={`rounded-md px-3 py-1.5 ${mode === "single" ? "bg-neutral-900 text-white" : "border border-neutral-300"}`}
        >
          One person
        </button>
        <button
          onClick={() => setMode("paste")}
          className={`rounded-md px-3 py-1.5 ${mode === "paste" ? "bg-neutral-900 text-white" : "border border-neutral-300"}`}
        >
          Paste a list
        </button>
      </div>

      {mode === "single" ? (
        <form onSubmit={handleSingleSubmit} className="mt-6 space-y-4">
          <Field label="Name" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <Field label="Company" value={form.company} onChange={(v) => setForm({ ...form, company: v })} />
          <Field label="Email" type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
          <Field
            label="Where you met"
            placeholder="e.g. SaaStr Annual, LinkedIn"
            value={form.metAt}
            onChange={(v) => setForm({ ...form, metAt: v })}
          />
          <div>
            <label className="block text-sm font-medium text-neutral-700">Notes</label>
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="What you talked about — used to personalize the follow-up"
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
              rows={3}
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-700 disabled:opacity-50"
          >
            {loading ? "Adding…" : "Add contact"}
          </button>
        </form>
      ) : (
        <form onSubmit={handlePasteSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-neutral-700">
              One person per line: Name, Company, Email, Met At
            </label>
            <textarea
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder={"Jane Doe, Acme Inc, jane@acme.com, SaaStr Annual\nJohn Smith, , john@smith.com,"}
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 font-mono text-sm"
              rows={8}
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-700 disabled:opacity-50"
          >
            {loading ? "Importing…" : "Import contacts"}
          </button>
        </form>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-neutral-700">{label}</label>
      <input
        type={type}
        required={required}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
      />
    </div>
  );
}
