import { NextResponse } from "next/server";
import { findApplicantByToken } from "@/lib/inviteLookup";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { encryptSsn, isValidSsn, ssnLast4 } from "@/lib/secureSsn";
import {
  ADDRESS_DOCS,
  BUCKET,
  CHILD_DOCS,
  FINANCIAL_DOCS,
  IDENTITY_DOCS,
  INCOME_DOCS,
  PAYMENT_METHODS,
} from "@/lib/docTypes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FileRef = { path: string; name: string; size: number };

class Invalid extends Error {}
function fail(message: string): never {
  throw new Invalid(message);
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown, min: number, max: number): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const a = await findApplicantByToken(body.t);
  if (!a) return NextResponse.json({ error: "This link is not valid." }, { status: 404 });
  if (a.documents_submitted_at) {
    return NextResponse.json({ error: "Your documents were already submitted." }, { status: 409 });
  }

  const db = supabaseAdmin();

  try {
    // Only files this applicant actually uploaded to their own folder are accepted.
    const { data: listing } = await db.storage.from(BUCKET).list(a.id, { limit: 200 });
    const allowed = new Set((listing || []).map((o) => `${a.id}/${o.name}`));

    const fileRef = (v: unknown): FileRef | null => {
      const f = obj(v);
      const path = typeof f.path === "string" ? f.path : "";
      if (!path.startsWith(`${a.id}/`) || !allowed.has(path)) return null;
      return { path, name: str(f.name, 150) || "document", size: Number(f.size) || 0 };
    };

    // ---- Applicant information review ----
    const review = obj(body.review);
    const fullName = str(review.fullName, 100);
    const address = str(review.address, 200);
    const phone = str(review.phone, 30);
    const situationChanged = str(review.changed, 3);
    const changeNote = str(review.changeNote, 1000);
    if (fullName.length < 3) fail("Enter your full legal name.");
    if (address.length < 5) fail("Enter your current address.");
    if (phone.replace(/\D/g, "").length < 7) fail("Enter a valid phone number.");
    if (!["yes", "no"].includes(situationChanged)) fail("Tell us whether your situation has changed.");
    if (situationChanged === "yes" && changeNote.length < 5) fail("Describe what has changed.");

    // ---- SSN ----
    const ssn = str(body.ssn, 20);
    if (!isValidSsn(ssn)) fail("Enter a valid 9-digit Social Security Number.");

    // ---- Household ----
    const household = obj(body.household);
    const adults = int(household.adults, 1, 20);
    const children = int(household.children, 0, 20);
    const householdChanged = str(household.changed, 3);
    if (adults === null) fail("Enter the number of adults in your household (at least 1).");
    if (children === null) fail("Enter the number of children in your household.");
    if (!["yes", "no"].includes(householdChanged)) fail("Tell us whether your household size has changed.");

    // ---- Document sections ----
    const sections = obj(body.sections);
    const docSection = (key: string, options: string[], label: string) => {
      const s = obj(sections[key]);
      const docType = str(s.docType, 80);
      if (!options.includes(docType)) fail(`Choose a document type for ${label}.`);
      const file = fileRef(s.file);
      if (!file) fail(`Upload a document for ${label}.`);
      return { docType, file };
    };
    const addressDoc = docSection("address", ADDRESS_DOCS, "Address Verification");
    const identityDoc = docSection("identity", IDENTITY_DOCS, "Applicant Verification");
    const financialDoc = docSection("financial", FINANCIAL_DOCS, "Financial Verification");
    const incomeDoc = docSection("income", INCOME_DOCS, "Income Verification");
    const financialDetails = str(body.financialDetails, 2000);

    // ---- Dependent children (optional) ----
    const rawKids = Array.isArray(body.children) ? body.children.slice(0, 15) : [];
    const kids = rawKids.map((k, i) => {
      const c = obj(k);
      const name = str(c.name, 100);
      const age = int(c.age, 0, 17);
      const docType = str(c.docType, 80);
      const file = fileRef(c.file);
      if (name.length < 2 || age === null || !CHILD_DOCS.includes(docType) || !file) {
        fail(`Complete all details and the document for child ${i + 1}.`);
      }
      return { name, age, docType, file };
    });

    // ---- Payment and certification ----
    const paymentMethod = str(body.paymentMethod, 80);
    if (!PAYMENT_METHODS.includes(paymentMethod)) fail("Choose how assistance should be issued.");
    if (body.certify !== true) fail("Please certify that the statements are true.");
    const signature = str(body.signature, 100);
    if (norm(signature) !== norm(fullName)) fail("Type your full legal name exactly as shown above to sign.");

    const nowIso = new Date().toISOString();
    const formData = {
      review: { fullName, address, phone, situationChanged, changeNote },
      household: { adults, children, changed: householdChanged },
      documents: {
        address: { docType: addressDoc.docType },
        identity: { docType: identityDoc.docType },
        financial: { docType: financialDoc.docType, details: financialDetails },
        income: { docType: incomeDoc.docType },
      },
      children: kids.map((k) => ({ name: k.name, age: k.age, docType: k.docType })),
      paymentMethod,
      certification: { signature, signedAt: nowIso },
    };

    // Mark submitted first (guarded so a double click can't submit twice).
    const { data: updated, error: updateError } = await db
      .from("applicants")
      .update({
        ssn_encrypted: encryptSsn(ssn),
        ssn_last4: ssnLast4(ssn),
        form_data: formData,
        documents_submitted_at: nowIso,
        stage: "submitted",
      })
      .eq("id", a.id)
      .is("documents_submitted_at", null)
      .select("id");

    if (updateError) throw updateError;
    if (!updated || updated.length === 0) {
      return NextResponse.json({ error: "Your documents were already submitted." }, { status: 409 });
    }

    const rows = [
      { kind: "address", file: addressDoc.file },
      { kind: "identity", file: identityDoc.file },
      { kind: "financial", file: financialDoc.file },
      { kind: "income", file: incomeDoc.file },
      ...kids.map((k) => ({ kind: "child", file: k.file })),
    ].map((r) => ({
      applicant_id: a.id,
      kind: r.kind,
      file_path: r.file.path,
      original_name: r.file.name,
      size_bytes: r.file.size,
    }));

    const { error: docsError } = await db.from("documents").insert(rows);
    if (docsError) {
      // Undo so the applicant can try again.
      await db
        .from("applicants")
        .update({ documents_submitted_at: null, stage: "under_review" })
        .eq("id", a.id);
      throw docsError;
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof Invalid) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    console.error("submit failed", e);
    return NextResponse.json(
      { error: "Something went wrong saving your documents. Please try again." },
      { status: 500 }
    );
  }
}