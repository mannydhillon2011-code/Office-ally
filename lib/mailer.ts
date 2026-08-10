import nodemailer from "nodemailer";

export type SmtpConfig = {
  smtpHost: string | null;
  smtpPort: number | null;
  smtpUser: string | null;
  smtpPass: string | null;
  smtpFrom: string | null;
};

export function isSmtpConfigured(config: SmtpConfig) {
  return Boolean(config.smtpHost && config.smtpPort && config.smtpUser && config.smtpPass);
}

export async function sendEmail(
  config: SmtpConfig,
  { to, subject, text }: { to: string; subject: string; text: string }
) {
  if (!isSmtpConfigured(config)) {
    throw new Error(
      "SMTP is not configured yet. Add your email credentials in Settings before sending."
    );
  }

  const transporter = nodemailer.createTransport({
    host: config.smtpHost!,
    port: config.smtpPort!,
    secure: config.smtpPort === 465,
    auth: { user: config.smtpUser!, pass: config.smtpPass! },
  });

  await transporter.sendMail({
    from: config.smtpFrom || config.smtpUser!,
    to,
    subject,
    text,
  });
}
