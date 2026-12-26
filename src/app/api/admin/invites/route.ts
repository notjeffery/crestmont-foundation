import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function siteOrigin(req: Request): string {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
  const proto =
    req.headers.get("x-forwarded-proto") ||
    (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

// Shows the real database error while developing; hides it in production.
function failure(message: string, error: unknown, status = 500) {
  console.error(message, error);
  const detail =
    process.env.NODE_ENV !== "production"
      ? ` (${(error as { message?: string })?.message || String(error)})`
      : "";
  return NextResponse.json({ error: message + detail }, { status });
}

export async function GET(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { data, error } = await supabaseAdmin()
      .from("applicants")
      .select(
        "id, created_at, full_name, email, phone, program, stage, invite_token, documents_submitted_at, user_id, link_first_opened_at, link_last_opened_at, last_login_at"
      )
      .order("created_at", { ascending: false });

    if (error) return failure("Could not load applicants.", error);

    const origin = siteOrigin(req);
    const applicants = (data || []).map((a) => ({
      id: a.id,
      createdAt: a.created_at,
      fullName: a.full_name,
      email: a.email,
      phone: a.phone,
      program: a.program,
      stage: a.stage,
      documentsSubmittedAt: a.documents_submitted_at,
      linkFirstOpenedAt: a.link_first_opened_at,
      linkLastOpenedAt: a.link_last_opened_at,
      lastLoginAt: a.last_login_at,
      hasLogin: Boolean(a.user_id),
      link: `${origin}/selected?t=${a.invite_token}`,
    }));
    return NextResponse.json({ applicants });
  } catch (e) {
    return failure("Could not load applicants.", e);
  }
}

export async function POST(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const clean = (v: unknown, max: number) =>
    String(typeof v === "string" ? v : "").trim().replace(/\s+/g, " ").slice(0, max);

  const fullName = clean(body.fullName, 100);
  const email = clean(body.email, 120).toLowerCase();
  const phone = clean(body.phone, 30);
  const program = clean(body.program, 60);

  if (fullName.length < 3) {
    return NextResponse.json({ error: "Enter the applicant's full name." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  try {
    const { data, error } = await supabaseAdmin()
      .from("applicants")
      .insert({
        full_name: fullName,
        email,
        phone: phone || null,
        program: program || null,
      })
      .select("invite_token")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "An applicant with this email already exists." },
          { status: 409 }
        );
      }
      return failure("Could not create the invite.", error);
    }

    return NextResponse.json({
      link: `${siteOrigin(req)}/selected?t=${data.invite_token}`,
    });
  } catch (e) {
    return failure("Could not create the invite.", e);
  }
}