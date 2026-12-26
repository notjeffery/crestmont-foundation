import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type InvitedApplicant = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  program: string | null;
  user_id: string | null;
  documents_submitted_at: string | null;
  stage: string;
};

// Finds the selected applicant that owns an invite token, or null.
export async function findApplicantByToken(token: unknown): Promise<InvitedApplicant | null> {
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) return null;
  const { data } = await supabaseAdmin()
    .from("applicants")
    .select("id, full_name, email, phone, program, user_id, documents_submitted_at, stage")
    .eq("invite_token", token)
    .maybeSingle();
  return (data as InvitedApplicant | null) ?? null;
}