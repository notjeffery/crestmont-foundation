import { NextResponse } from "next/server";
import { beforeYouApply, steps } from "@/lib/applicationSchema";
import { buildReportPdf, type ReportSection } from "@/lib/pdfReport";
import { sendReportEmail } from "@/lib/mailer";
import { findMissingRequired } from "@/lib/validateApplication";

// Receives the full multi-step application, turns it into a PDF and emails it to the team.
export const runtime = "nodejs";

const MAX_CHILDREN = 10;

// The per-child fields are built in ApplicationForm.tsx (ChildCard), not in the schema.
const childFields: [suffix: string, label: string][] = [
  ["Name", "Child name"],
  ["Age", "Child age"],
  ["Relationship", "Child relationship to applicant"],
  ["SupportRequested", "Child support requested"],
  ["ImmediateRisk", "Immediate child risk"],
  ["TaxStatus", "Child 2025 tax return status"],
];

const oneLine = (v: unknown, max = 200) =>
  String(v ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
const clean = (v: unknown, max = 2000) =>
  String(v ?? "").replace(/\r/g, "").trim().slice(0, max);

// Only fields that exist in the form are accepted; anything else is ignored.
function allowedKeys() {
  const keys = new Set<string>(["program", "zip", "website"]);
  beforeYouApply.certifications.forEach((c) => keys.add(c.name));
  for (const s of steps) {
    for (const f of s.fields) {
      if (f.kind === "children") continue;
      if (f.kind === "group") f.fields.forEach((sub) => keys.add(sub.name));
      else keys.add(f.name);
    }
  }
  for (let n = 1; n <= MAX_CHILDREN; n++) {
    childFields.forEach(([suffix]) => keys.add(`child${n}${suffix}`));
  }
  return keys;
}

function readBody(body: unknown) {
  const allowed = allowedKeys();
  const data: Record<string, string> = {};
  if (!body || typeof body !== "object") return data;
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    if (!allowed.has(key)) continue;
    data[key] = Array.isArray(value)
      ? value.slice(0, 30).map((v) => clean(v, 200)).join(", ")
      : clean(value);
  }
  return data;
}

export async function POST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const d = readBody(raw);

  // Hidden spam-trap field: real people leave it empty, bots fill it in.
  if (d.website) return NextResponse.json({ ok: true });

  const first = oneLine(d.firstName, 80);
  const last = oneLine(d.lastName, 80);
  const phone = oneLine(d.phone, 40);
  const email = oneLine(d.email, 160);

  if (!first || !last || (!phone && !email)) {
    return NextResponse.json(
      { error: "Please fill in your name and a phone number or email before submitting." },
      { status: 400 },
    );
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  const missing = findMissingRequired(d);
  if (missing) {
    return NextResponse.json({ error: `Please complete: ${missing}.` }, { status: 400 });
  }

  const fullName = `${first} ${last}`;
  const amount = oneLine(d.amountRequested, 20);
  const received = new Date().toLocaleString("en-US", {
    timeZone: "America/New_York",
    dateStyle: "medium",
    timeStyle: "short",
  });

  const sections: ReportSection[] = [
    {
      heading: "Summary",
      rows: [
        ["Applicant", fullName],
        ["Phone", phone || "Not given"],
        ["Email", email || "Not given"],
        ["Preferred contact", d.preferredContact || "Not given"],
        ["Assistance requested", d.assistanceType || "Not given"],
        ["Amount requested", amount ? `$${amount}` : "Not given"],
        ["Program selected", d.program || "Not specified"],
        ["ZIP code", d.zip || "Not given"],
      ],
    },
  ];

  for (const s of steps) {
    const rows: [string, string][] = [];
    for (const f of s.fields) {
      if (f.kind === "children") {
        if (d.hasDependentChildren !== "Yes") continue;
        const count = Math.min(Math.max(parseInt(d.childCount ?? "", 10) || 0, 0), MAX_CHILDREN);
        for (let n = 1; n <= count; n++) {
          for (const [suffix, label] of childFields) {
            rows.push([`Child ${n}: ${label}`, d[`child${n}${suffix}`] ?? ""]);
          }
        }
        continue;
      }
      if (f.kind === "group") {
        const groupLabel = f.label.replace(/\s*\*\s*$/, "");
        for (const sub of f.fields) rows.push([`${groupLabel} - ${sub.label}`, d[sub.name] ?? ""]);
        continue;
      }
      if (f.dependsOn && d[f.dependsOn.name] !== f.dependsOn.value) continue;
      rows.push([f.label, d[f.name] ?? ""]);
    }
    sections.push({ heading: s.title, rows });
  }

  sections.push({
    heading: beforeYouApply.certificationTitle,
    rows: beforeYouApply.certifications.map((c) => [
      c.text,
      d[c.name] === "Agreed" ? "Agreed" : "NOT agreed",
    ]),
  });

  try {
    const pdf = await buildReportPdf({
      title: "Crestmont Foundation",
      subtitle: `Assistance application: ${fullName}`,
      meta: `Received ${received} (Eastern Time)`,
      sections,
    });

    const day = new Date().toISOString().slice(0, 10);
    const safeName = fullName.replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 40) || "applicant";

    await sendReportEmail({
      fromName: `Crestmont Foundation Application: ${fullName}`,
      subject: `New application: ${fullName}${amount ? ` - $${amount}` : ""}${d.program ? ` (${oneLine(d.program, 60)})` : ""}`,
      text: `A new assistance application was submitted by ${fullName}.\n\nPhone: ${phone || "-"}\nEmail: ${email || "-"}\nAssistance: ${d.assistanceType || "-"}\nAmount requested: ${amount ? `$${amount}` : "-"}\n\nThe full application is attached as a PDF.`,
      replyTo: email || undefined,
      filename: `application-${day}-${safeName}.pdf`,
      pdf,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to send application email", err);
    return NextResponse.json(
      { error: "We couldn't send your application. Please try again." },
      { status: 500 },
    );
  }
}
