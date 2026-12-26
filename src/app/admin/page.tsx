"use client";

import { useCallback, useEffect, useState } from "react";

type Applicant = {
  id: string;
  createdAt: string;
  fullName: string;
  email: string;
  phone: string | null;
  program: string | null;
  stage: string;
  documentsSubmittedAt: string | null;
  linkFirstOpenedAt: string | null;
  linkLastOpenedAt: string | null;
  lastLoginAt: string | null;
  hasLogin: boolean;
  link: string;
};

const STAGE_LABELS: Record<string, string> = {
  under_review: "Under review",
  submitted: "Submitted",
  approved: "Approved",
  donor_matching: "Donor matching",
  disbursement: "Disbursement",
};

const inputClass =
  "w-full rounded border border-ink/20 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-burnt";

function when(value: string | null): string {
  if (!value) return "Never";
  return new Date(value).toLocaleString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function AdminPage() {
  const [state, setState] = useState<"loading" | "login" | "ready">("loading");
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", program: "" });
  const [newLink, setNewLink] = useState("");
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/invites", { cache: "no-store" });
    if (res.status === 401) {
      setState("login");
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not load applicants.");
      setState("login");
      return;
    }
    setApplicants(data.applicants || []);
    setState("ready");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not sign in.");
      return;
    }
    setPassword("");
    await load();
  }

  async function signOut() {
    await fetch("/api/admin/login", { method: "DELETE" });
    setApplicants([]);
    setNewLink("");
    setState("login");
  }

  async function createInvite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNewLink("");
    const res = await fetch("/api/admin/invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not create the invite.");
      return;
    }
    setNewLink(data.link);
    setForm({ fullName: "", email: "", phone: "", program: "" });
    await load();
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      window.prompt("Copy this link:", text);
    }
  }

  if (state === "loading") {
    return <main className="min-h-screen bg-cream p-8 text-ink">Loading...</main>;
  }

  if (state === "login") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-cream p-6 text-ink">
        <form onSubmit={signIn} className="w-full max-w-sm space-y-4 rounded-lg bg-white p-6 shadow">
          <h1 className="text-xl font-semibold">Crestmont admin</h1>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Admin password"
            className={inputClass}
            autoFocus
          />
          {error && <p className="text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={busy || !password}
            className="w-full rounded bg-burnt px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-cream p-6 text-ink">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Selected applicants</h1>
          <button onClick={signOut} className="text-sm underline">
            Sign out
          </button>
        </div>

        <form onSubmit={createInvite} className="space-y-4 rounded-lg bg-white p-6 shadow">
          <h2 className="font-semibold">Create an invite link</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              className={inputClass}
              placeholder="Full legal name"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              required
            />
            <input
              className={inputClass}
              type="email"
              placeholder="Email address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
            <input
              className={inputClass}
              placeholder="Phone (optional)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <input
              className={inputClass}
              placeholder="Program, e.g. Housing (optional)"
              value={form.program}
              onChange={(e) => setForm({ ...form, program: e.target.value })}
            />
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-burnt px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Creating..." : "Create invite"}
          </button>

          {newLink && (
            <div className="rounded border border-burnt/40 bg-cream p-3 text-sm">
              <p className="mb-2 font-medium">Invite link created. Email it to the applicant from support@:</p>
              <p className="break-all">{newLink}</p>
              <button type="button" onClick={() => copy(newLink)} className="mt-2 underline">
                {copied === newLink ? "Copied" : "Copy link"}
              </button>
            </div>
          )}
        </form>

        <div className="overflow-x-auto rounded-lg bg-white shadow">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink/10 text-xs uppercase text-ink/60">
              <tr>
                <th className="p-3">Applicant</th>
                <th className="p-3">Stage</th>
                <th className="p-3">Link opened</th>
                <th className="p-3">Documents</th>
                <th className="p-3">Account</th>
                <th className="p-3">Last login</th>
                <th className="p-3">Link</th>
              </tr>
            </thead>
            <tbody>
              {applicants.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-4 text-ink/60">
                    No selected applicants yet.
                  </td>
                </tr>
              )}
              {applicants.map((a) => (
                <tr key={a.id} className="border-b border-ink/5 align-top">
                  <td className="p-3">
                    <div className="font-medium">{a.fullName}</div>
                    <div className="text-ink/60">{a.email}</div>
                    {a.program && <div className="text-ink/60">{a.program}</div>}
                  </td>
                  <td className="p-3">{STAGE_LABELS[a.stage] || a.stage}</td>
                  <td className="p-3">
                    <div>First: {when(a.linkFirstOpenedAt)}</div>
                    <div className="text-ink/60">Latest: {when(a.linkLastOpenedAt)}</div>
                  </td>
                  <td className="p-3">
                    {a.documentsSubmittedAt ? when(a.documentsSubmittedAt) : "Not yet"}
                  </td>
                  <td className="p-3">{a.hasLogin ? "Created" : "No"}</td>
                  <td className="p-3">{when(a.lastLoginAt)}</td>
                  <td className="p-3">
                    <button onClick={() => copy(a.link)} className="underline">
                      {copied === a.link ? "Copied" : "Copy link"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}