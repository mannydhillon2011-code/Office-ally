import Link from "next/link";

const features = [
  {
    title: "Never forget a follow-up",
    body: "Log who you met and NetworkNext drafts a personalized next-day email automatically — you just review and hit send.",
  },
  {
    title: "Find them on LinkedIn",
    body: "One click opens a prefilled LinkedIn search so you can connect yourself — no risky automation that gets accounts banned.",
  },
  {
    title: "Book the follow-up meeting",
    body: "Every follow-up includes your personal booking link. They pick a time that works, you get a confirmed meeting.",
  },
];

export default function Home() {
  return (
    <div>
      <section className="mx-auto max-w-5xl px-6 py-24 text-center">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Turn networking into relationships.
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-neutral-600">
          NetworkNext follows up with everyone you meet — the day after you meet them —
          drafts the email, helps you connect on LinkedIn, and gets a meeting on the calendar.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link
            href="/register"
            className="rounded-md bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-700"
          >
            Start free trial
          </Link>
          <Link
            href="/login"
            className="rounded-md border border-neutral-300 px-5 py-2.5 text-sm font-medium hover:bg-neutral-50"
          >
            Log in
          </Link>
        </div>
      </section>

      <section className="border-t border-neutral-200 bg-neutral-50">
        <div className="mx-auto grid max-w-5xl gap-8 px-6 py-16 sm:grid-cols-3">
          {features.map((f) => (
            <div key={f.title}>
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-neutral-600">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 py-16 text-center text-sm text-neutral-500">
        Every email is drafted for your review before it sends, and LinkedIn connections
        are always made by you with one click — never automated. That keeps your sender
        reputation clean and your account in good standing.
      </section>
    </div>
  );
}
