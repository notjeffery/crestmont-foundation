import { NextResponse } from "next/server";
import { findApplicantByToken } from "@/lib/inviteLookup";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Called when the invite page opens. Returns the applicant's basics and records the visit.
export async function POST(req: Request) {
  let body: { t?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const a = await findApplicantByToken(body.t);
  if (!a) {
    return NextResponse.json(
      { error: "This link is not valid. Please contact support@crestmontfoundation.org." },
      { status: 404 }
    );
  }

  const now = new Date().toISOString();
  const db = supabaseAdmin();
  await db.from("applicants").update({ link_last_opened_at: now }).eq("id", a.id);
  await db
    .from("applicants")
    .update({ link_first_opened_at: now })
    .eq("id", a.id)
    .is("link_first_opened_at", null);

  return NextResponse.json({
    fullName: a.full_name,
    email: a.email,
    phone: a.phone || "",
    program: a.program || "",
    submitted: Boolean(a.documents_submitted_at),
    hasLogin: Boolean(a.user_id),
  });
}