export type FollowUpInputs = {
  contactName: string;
  contactCompany?: string | null;
  metAt?: string | null;
  notes?: string | null;
  senderName?: string | null;
};

/**
 * Personalized template-based draft. Kept dependency-free so the product
 * works out of the box; swap the body of this function for a call to an
 * LLM (Claude, etc.) to generate richer, context-aware copy if desired.
 */
export function generateFollowUp({
  contactName,
  contactCompany,
  metAt,
  notes,
  senderName,
}: FollowUpInputs): { subject: string; body: string } {
  const firstName = contactName.split(" ")[0];
  const where = metAt ? ` at ${metAt}` : "";
  const companyMention = contactCompany ? ` at ${contactCompany}` : "";

  const subject = `Great meeting you${where || companyMention}`;

  const noteLine = notes
    ? `I especially enjoyed hearing about ${notes.trim().replace(/\.$/, "")}.`
    : "";

  const body = [
    `Hi ${firstName},`,
    "",
    `It was great connecting with you${where}${!metAt && companyMention ? ` and learning about your work${companyMention}` : ""}. ${noteLine}`.trim(),
    "",
    "I'd love to keep the conversation going — would you be open to a quick call sometime in the next couple of weeks? I've included a link below to grab a time that works for you.",
    "",
    "{{BOOKING_LINK}}",
    "",
    "Looking forward to staying in touch.",
    "",
    "Best,",
    senderName || "{{SENDER_NAME}}",
  ]
    .filter((line, i, arr) => !(line === "" && arr[i - 1] === ""))
    .join("\n");

  return { subject, body };
}
