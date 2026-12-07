import nodemailer from "nodemailer";

type ReportEmail = {
  /** Name shown as the sender, for example "Crestmont Foundation Application: Jane Doe". */
  fromName?: string;
  subject: string;
  text: string;
  replyTo?: string;
  filename: string;
  pdf: Buffer;
};

/**
 * Emails a PDF report to the Crestmont team through the Zoho mailbox.
 * Settings come from environment variables (.env.local on your computer,
 * Vercel Environment Variables when live). Never put the password in code.
 */
export async function sendReportEmail({ fromName, subject, text, replyTo, filename, pdf }: ReportEmail) {
  const { SMTP_USER, SMTP_PASS, APPLICATIONS_TO } = process.env;
  if (!SMTP_USER || !SMTP_PASS || !APPLICATIONS_TO) {
    throw new Error("Missing SMTP_USER, SMTP_PASS or APPLICATIONS_TO");
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.zoho.com",
    port: 465,
    secure: true,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  await transporter.sendMail({
    from: { name: fromName || "Crestmont Foundation", address: SMTP_USER },
    to: APPLICATIONS_TO,
    replyTo,
    subject,
    text,
    attachments: [{ filename, content: pdf, contentType: "application/pdf" }],
  });
}
