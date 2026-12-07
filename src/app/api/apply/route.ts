import { NextResponse } from "next/server";
import { needs } from "@/lib/needs";
import { buildReportPdf } from "@/lib/pdfReport";
import { sendReportEmail } from "@/lib/mailer";

// Receives the quick "Get Help" request, turns it into a PDF and emails it to the team.
export const runtime = "nodejs";

const urgencyLabels: Record<string, string> = {
  today: "Emergency: needs help today",
  week: "Within the next week",
  planning: "Planning ahead",
};
const contactLabels: Record<string, string> = {
  phone: "Phone call",
  text: "Text message",
  email: "Email",
};

const oneLine = (v: unknown, max = 200) =>
  String(v ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
const multiLine = (v: unknown, max = 2000) =>
  String(v ?? "").replace(/\r/g, "").trim().slice(0, max);

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  // Hidden spam-trap field: real people leave it empty, bots fill it in.
  if (oneLine(body.website)) return NextResponse.json({ ok: true });

  const name = oneLine(body.name, 120);
  const zip = oneLine(body.zip, 10);
  const phone = oneLine(body.phone, 40);
  const email = oneLine(body.email, 160);
  const needId = oneLine(body.need, 40);
  const contactKey = oneLine(body.contact, 20);
  const urgencyKey = oneLine(body.urgency, 20);
  const message = multiLine(body.message);
  const consent = body.consent === true;

  const need = needs.find((n) => n.id === needId);
  if (!name || !/^\d{5}$/.test(zip) || (!phone && !email) || !need || !consent) {
    return NextResponse.json({ error: "Please check the form and try again." }, { status: 400 });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  const urgency = urgencyLabels[urgencyKey] ?? "Not given";
  const received = new Date().toLocaleString("en-US", {
    timeZone: "America/New_York",
    dateStyle: "medium",
    timeStyle: "short",
  });

  try {
    const pdf = await buildReportPdf({
      title: "Crestmont Foundation",
      subtitle: "New help request (quick request form)",
      meta: `Received ${received} (Eastern Time)`,
      sections: [
        {
          rows: [
            ["Name", name],
            ["Needs help with", need.label],
            ["How soon", urgency],
            ["ZIP code", zip],
            ["Phone", phone || "Not given"],
            ["Email", email || "Not given"],
            ["Best way to reach", contactLabels[contactKey] ?? "Not given"],
            ["Message", message || "None"],
          ],
        },
      ],
      footer: "Applicant agreed to be contacted about this request.",
    });

    const day = new Date().toISOString().slice(0, 10);
    const safeName = name.replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 30) || "applicant";

    await sendReportEmail({
      subject: `${urgencyKey === "today" ? "URGENT: " : ""}New request: ${need.label} (${name})`,
      text: `New help request from ${name}.\n\nNeed: ${need.label}\nHow soon: ${urgency}\nZIP: ${zip}\nPhone: ${phone || "-"}\nEmail: ${email || "-"}\n\nThe full request is attached as a PDF.`,
      replyTo: email || undefined,
      filename: `request-${day}-${safeName}.pdf`,
      pdf,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to send help request email", err);
    return NextResponse.json(
      { error: "We couldn't send your request. Please try again." },
      { status: 500 },
    );
  }
}
