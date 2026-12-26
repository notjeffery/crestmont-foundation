import { NextResponse } from "next/server";
import crypto from "crypto";
import { findApplicantByToken } from "@/lib/inviteLookup";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { ALLOWED_EXT, BUCKET, MAX_FILE_BYTES, UPLOAD_SECTIONS } from "@/lib/docTypes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Gives the browser a one-time permission to upload one file into the applicant's own folder.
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

  const section = String(body.section || "");
  if (!UPLOAD_SECTIONS.includes(section)) {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }

  const size = Number(body.size);
  if (!Number.isFinite(size) || size <= 0 || size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "The file must be 10 MB or smaller." }, { status: 400 });
  }

  const ext = (String(body.fileName || "").split(".").pop() || "").toLowerCase();
  if (!ALLOWED_EXT.includes(ext)) {
    return NextResponse.json({ error: "Upload a PDF, JPG, PNG or HEIC file." }, { status: 400 });
  }

  const db = supabaseAdmin();
  const { data: existing } = await db.storage.from(BUCKET).list(a.id, { limit: 200 });
  if ((existing?.length || 0) >= 40) {
    return NextResponse.json({ error: "Too many files uploaded." }, { status: 429 });
  }

  const path = `${a.id}/${section}-${crypto.randomUUID()}.${ext}`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("createSignedUploadUrl failed", error);
    return NextResponse.json({ error: "Could not start the upload." }, { status: 500 });
  }

  return NextResponse.json({ path: data.path, token: data.token });
}