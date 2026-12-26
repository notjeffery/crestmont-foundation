"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabaseBrowser";
import SubmittedPanel from "@/components/selected/SubmittedPanel";
import {
  ADDRESS_DOCS,
  BUCKET,
  CHILD_DOCS,
  FINANCIAL_DOCS,
  IDENTITY_DOCS,
  INCOME_DOCS,
  MAX_FILE_BYTES,
  PAYMENT_METHODS,
} from "@/lib/docTypes";

type FileRef = { path: string; name: string; size: number };
type DocState = { docType: string; file: FileRef | null };
type ChildState = DocState & { id: number; name: string; age: string };
type Loaded = {
  fullName: string;
  email: string;
  phone: string;
  program: string;
  submitted: boolean;
  hasLogin: boolean;
};

const inputClass =
  "w-full rounded border border-ink/25 bg-white px-3 py-2.5 text-base text-ink outline-none focus:border-burnt";

function formatSsn(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 9);
  if (d.length <= 3) return d;
  if (d.length <= 5) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}

async function uploadFile(token: string, section: string, file: File): Promise<FileRef> {
  if (file.size > MAX_FILE_BYTES) throw new Error("The file is too large. The maximum is 10 MB.");
  const res = await fetch("/api/selected/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ t: token, section, fileName: file.name, size: file.size }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Could not start the upload.");
  const { error } = await supabaseBrowser()
    .storage.from(BUCKET)
    .uploadToSignedUrl(data.path, data.token, file, { contentType: file.type || undefined });
  if (error) throw new Error("The upload failed. Please try again.");
  return { path: data.path, name: file.name, size: file.size };
}

function Card({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-ink/15 bg-white p-6 shadow-sm">
      <h2 className="mb-1 text-xl font-semibold text-burnt">{title}</h2>
      {intro && <p className="mb-4 text-sm text-ink/70">{intro}</p>}
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-ink">{label}</span>
      {children}
    </label>
  );
}

function YesNo({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex gap-6">
      {["no", "yes"].map((v) => (
        <label key={v} className="flex items-center gap-2 text-base">
          <input
            type="radio"
            name={name}
            value={v}
            checked={value === v}
            onChange={() => onChange(v)}
          />
          {v === "yes" ? "Yes" : "No"}
        </label>
      ))}
    </div>
  );
}

function DocBlock({
  token,
  section,
  options,
  value,
  onChange,
}: {
  token: string;
  section: string;
  options: string[];
  value: DocState;
  onChange: (v: DocState) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      const ref = await uploadFile(token, section, file);
      onChange({ ...value, file: ref });
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "The upload failed.");
      onChange({ ...value, file: null });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Field label="Document type">
        <select
          className={inputClass}
          value={value.docType}
          onChange={(e) => onChange({ ...value, docType: e.target.value })}
        >
          <option value="">Select a document type</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </Field>
      <div>
        <span className="mb-1 block text-sm font-semibold text-ink">
          Upload document (PDF, JPG, PNG or HEIC, max 10 MB)
        </span>
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.heic"
          onChange={pick}
          disabled={busy}
          className="block w-full text-sm"
        />
        {busy && <p className="mt-1 text-sm text-ink/70">Uploading...</p>}
        {!busy && value.file && (
          <p className="mt-1 text-sm text-green-800">Uploaded: {value.file.name}</p>
        )}
        {err && <p className="mt-1 text-sm text-red-700">{err}</p>}
      </div>
    </>
  );
}

export default function SelectedPage() {
  const [status, setStatus] = useState<"loading" | "invalid" | "ready" | "done">("loading");
  const [message, setMessage] = useState("");
  const [token, setToken] = useState("");
  const [info, setInfo] = useState<Loaded | null>(null);

  const [review, setReview] = useState({
    fullName: "",
    address: "",
    phone: "",
    changed: "",
    changeNote: "",
  });
  const [ssn, setSsn] = useState("");
  const [showSsn, setShowSsn] = useState(false);
  const [household, setHousehold] = useState({ adults: "", children: "", changed: "" });
  const [address, setAddress] = useState<DocState>({ docType: "", file: null });
  const [identity, setIdentity] = useState<DocState>({ docType: "", file: null });
  const [financial, setFinancial] = useState<DocState>({ docType: "", file: null });
  const [financialDetails, setFinancialDetails] = useState("");
  const [income, setIncome] = useState<DocState>({ docType: "", file: null });
  const [kids, setKids] = useState<ChildState[]>([]);
  const [nextKidId, setNextKidId] = useState(1);
  const [payment, setPayment] = useState("");
  const [certify, setCertify] = useState(false);
  const [signature, setSignature] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t") || "";
    setToken(t);
    if (!t) {
      setStatus("invalid");
      setMessage("This link is not valid. Please contact support@crestmontfoundation.org.");
      return;
    }
    fetch("/api/selected/info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ t }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setStatus("invalid");
          setMessage(data.error || "This link is not valid.");
          return;
        }
        setInfo(data);
        setReview((r) => ({ ...r, fullName: data.fullName, phone: data.phone }));
        setStatus(data.submitted ? "done" : "ready");
      })
      .catch(() => {
        setStatus("invalid");
        setMessage("We could not load this page. Please check your connection and try again.");
      });
  }, []);

  function validate(): string {
    if (review.fullName.trim().length < 3) return "Enter your full legal name.";
    if (review.address.trim().length < 5) return "Enter your current address.";
    if (review.phone.replace(/\D/g, "").length < 7) return "Enter a valid phone number.";
    if (!review.changed) return "Tell us whether your situation has changed.";
    if (review.changed === "yes" && review.changeNote.trim().length < 5)
      return "Please describe what has changed.";
    if (!address.docType || !address.file) return "Address Verification: choose a document type and upload it.";
    if (ssn.replace(/\D/g, "").length !== 9) return "Enter your 9-digit Social Security Number.";
    if (!identity.docType || !identity.file) return "Applicant Verification: choose a document type and upload it.";
    if (!household.adults || Number(household.adults) < 1) return "Enter the number of adults in your household.";
    if (household.children === "") return "Enter the number of children in your household (0 if none).";
    if (!household.changed) return "Tell us whether your household size has changed.";
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i];
      if (k.name.trim().length < 2 || k.age === "" || !k.docType || !k.file)
        return `Complete all details and the document for child ${i + 1}, or remove that child.`;
    }
    if (!financial.docType || !financial.file) return "Financial Verification: choose a document type and upload it.";
    if (!income.docType || !income.file) return "Income Verification: choose a document type and upload it.";
    if (!payment) return "Choose how assistance should be issued.";
    if (!certify) return "Please certify that the statements are true.";
    if (signature.trim().toLowerCase().replace(/\s+/g, " ") !== review.fullName.trim().toLowerCase().replace(/\s+/g, " "))
      return "Type your full legal name exactly as shown above to sign.";
    return "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setSending(true);
    try {
      const res = await fetch("/api/selected/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          t: token,
          review,
          ssn,
          household,
          sections: { address, identity, financial, income },
          financialDetails,
          children: kids.map((k) => ({ name: k.name, age: k.age, docType: k.docType, file: k.file })),
          paymentMethod: payment,
          certify,
          signature,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      window.scrollTo({ top: 0 });
      setStatus("done");
    } catch {
      setError("We could not reach the server. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  const today = new Date().toLocaleDateString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  });

  if (status === "loading") {
    return <main className="min-h-screen bg-cream p-8 text-ink">Loading...</main>;
  }

  if (status === "invalid") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-cream p-6 text-ink">
        <div className="max-w-md rounded-lg bg-white p-8 text-center shadow">
          <h1 className="mb-2 text-xl font-semibold">We can&apos;t open this page</h1>
          <p className="text-ink/80">{message}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-cream text-ink">
      <header className="border-b-4 border-burnt bg-white py-8 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-burnt">
          Crestmont Foundation
        </p>
        <h1 className="mt-2 text-3xl font-semibold">Assistance Selection &amp; Confirmation</h1>
      </header>

      <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
        <div className="rounded-lg border-2 border-burnt bg-white p-4 text-center text-xl font-semibold tracking-wide text-burnt">
          ✦ SELECTED ✦
        </div>

        {status === "done" && info ? (
          <SubmittedPanel token={token} email={info.email} hasLogin={info.hasLogin} />
        ) : (
          <form onSubmit={submit} className="space-y-6">
            <p>Thank you for submitting your application to the Crestmont Foundation.</p>
            <p>
              Your application has progressed to the next stage of our review process. Before a
              final determination can be made, we need a few additional details to help us verify
              the information provided and better understand your household&apos;s current needs.
            </p>

            <Card
              title="Applicant Information Review"
              intro="Please review the information you previously submitted. If any information has changed since your original application, please update it below."
            >
              <Field label="Full Legal Name">
                <input
                  className={inputClass}
                  value={review.fullName}
                  onChange={(e) => setReview({ ...review, fullName: e.target.value })}
                />
              </Field>
              <Field label="Current Address">
                <input
                  className={inputClass}
                  value={review.address}
                  onChange={(e) => setReview({ ...review, address: e.target.value })}
                  autoComplete="street-address"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Phone Number">
                  <input
                    className={inputClass}
                    type="tel"
                    value={review.phone}
                    onChange={(e) => setReview({ ...review, phone: e.target.value })}
                  />
                </Field>
                <Field label="Email Address">
                  <input
                    className={`${inputClass} bg-ink/5`}
                    value={info?.email || ""}
                    readOnly
                  />
                </Field>
              </div>
              <p className="text-xs text-ink/60">
                Your email is used for your login. To change it, contact support@crestmontfoundation.org.
              </p>
              <div>
                <span className="mb-1 block text-sm font-semibold">
                  Has your household situation changed since submitting your application?
                </span>
                <YesNo
                  name="changed"
                  value={review.changed}
                  onChange={(v) => setReview({ ...review, changed: v })}
                />
              </div>
              {review.changed === "yes" && (
                <Field label="Please describe what has changed">
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={review.changeNote}
                    onChange={(e) => setReview({ ...review, changeNote: e.target.value })}
                  />
                </Field>
              )}
            </Card>

            <Card
              title="Address Verification"
              intro="Please indicate which document you have available showing your current address, dated within the last 60 days, and upload it below."
            >
              <DocBlock token={token} section="address" options={ADDRESS_DOCS} value={address} onChange={setAddress} />
            </Card>

            <Card
              title="Social Security Number"
              intro="For verification and eligibility purposes only, please provide your Social Security Number. It is encrypted before it is stored and used solely to process your application."
            >
              <Field label="SSN">
                <div className="flex gap-2">
                  <input
                    className={inputClass}
                    type={showSsn ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="123-45-6789"
                    value={ssn}
                    onChange={(e) => setSsn(formatSsn(e.target.value))}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSsn(!showSsn)}
                    className="rounded border border-ink/25 px-3 text-sm"
                  >
                    {showSsn ? "Hide" : "Show"}
                  </button>
                </div>
              </Field>
            </Card>

            <Card title="Applicant Verification" intro="Please upload one valid government-issued photo identification.">
              <DocBlock token={token} section="identity" options={IDENTITY_DOCS} value={identity} onChange={setIdentity} />
            </Card>

            <Card title="Household Verification" intro="Please confirm the number of people currently living in your household.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Adults (18+)">
                  <input
                    className={inputClass}
                    type="number"
                    min={1}
                    value={household.adults}
                    onChange={(e) => setHousehold({ ...household, adults: e.target.value })}
                  />
                </Field>
                <Field label="Children (0-17)">
                  <input
                    className={inputClass}
                    type="number"
                    min={0}
                    value={household.children}
                    onChange={(e) => setHousehold({ ...household, children: e.target.value })}
                  />
                </Field>
              </div>
              <div>
                <span className="mb-1 block text-sm font-semibold">
                  Has your household size changed since applying?
                </span>
                <YesNo
                  name="householdChanged"
                  value={household.changed}
                  onChange={(v) => setHousehold({ ...household, changed: v })}
                />
              </div>
            </Card>

            <Card
              title="Dependent Child Verification"
              intro="Complete only if you requested additional Child Household Support. Please list each dependent child in your application."
            >
              {kids.map((k, i) => (
                <div key={k.id} className="space-y-4 rounded border border-ink/15 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">Child {i + 1}</span>
                    <button
                      type="button"
                      className="text-sm underline"
                      onClick={() => setKids(kids.filter((x) => x.id !== k.id))}
                    >
                      Remove
                    </button>
                  </div>
                  <DocBlock
                    token={token}
                    section="child"
                    options={CHILD_DOCS}
                    value={{ docType: k.docType, file: k.file }}
                    onChange={(v) =>
                      setKids(kids.map((x) => (x.id === k.id ? { ...x, docType: v.docType, file: v.file } : x)))
                    }
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Child's Full Name">
                      <input
                        className={inputClass}
                        value={k.name}
                        onChange={(e) =>
                          setKids(kids.map((x) => (x.id === k.id ? { ...x, name: e.target.value } : x)))
                        }
                      />
                    </Field>
                    <Field label="Age">
                      <input
                        className={inputClass}
                        type="number"
                        min={0}
                        max={17}
                        value={k.age}
                        onChange={(e) =>
                          setKids(kids.map((x) => (x.id === k.id ? { ...x, age: e.target.value } : x)))
                        }
                      />
                    </Field>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setKids([...kids, { id: nextKidId, docType: "", file: null, name: "", age: "" }]);
                  setNextKidId(nextKidId + 1);
                }}
                className="rounded border-2 border-dashed border-burnt/60 px-4 py-2 text-sm font-semibold text-burnt"
              >
                + {kids.length === 0 ? "Add a child" : "Add another child"}
              </button>
            </Card>

            <Card
              title="Financial Verification"
              intro="Please indicate which document you have available supporting the hardship described in your original application, and upload it below."
            >
              <DocBlock token={token} section="financial" options={FINANCIAL_DOCS} value={financial} onChange={setFinancial} />
              <Field label="Additional details (optional)">
                <textarea
                  className={inputClass}
                  rows={3}
                  value={financialDetails}
                  onChange={(e) => setFinancialDetails(e.target.value)}
                />
              </Field>
            </Card>

            <Card
              title="Income Verification"
              intro="Please indicate which document you have available that verifies your household income, and upload it below."
            >
              <DocBlock token={token} section="income" options={INCOME_DOCS} value={income} onChange={setIncome} />
            </Card>

            <Card
              title="Payment Information"
              intro="If your application receives final approval, how should assistance be issued?"
            >
              <select className={inputClass} value={payment} onChange={(e) => setPayment(e.target.value)}>
                <option value="">Select a payment method</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Card>

            <Card title="Applicant Certification">
              <p className="text-sm">By signing below, I certify that:</p>
              <ul className="list-disc space-y-1 pl-6 text-sm">
                <li>The information provided in my original application remains true and accurate, or I have updated any changes above.</li>
                <li>The documents submitted are authentic and belong to me or my household.</li>
                <li>I understand that the proposed assistance amount is not a final approval and remains subject to successful verification.</li>
                <li>I authorize the Crestmont Foundation to verify the information provided for the purpose of determining eligibility.</li>
              </ul>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={certify} onChange={(e) => setCertify(e.target.checked)} />
                I certify that the above statements are true.
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Applicant Signature (type full name)">
                  <input className={inputClass} value={signature} onChange={(e) => setSignature(e.target.value)} />
                </Field>
                <Field label="Date">
                  <input className={`${inputClass} bg-ink/5`} value={today} readOnly />
                </Field>
              </div>
            </Card>

            <Card title="What Happens Next?">
              <p className="text-sm">
                Once the requested information is received, the Crestmont Foundation will continue
                its review. If additional information or documentation is needed, a member of the
                review team may contact you.
              </p>
              <p className="text-sm">
                After you submit, you will create a login so you can follow the progress of your
                application at any time.
              </p>
            </Card>

            {error && (
              <p className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>
            )}
            <button
              type="submit"
              disabled={sending}
              className="w-full rounded-lg bg-burnt px-6 py-4 text-lg font-semibold text-white disabled:opacity-50"
            >
              {sending ? "Submitting..." : "Submit Documents"}
            </button>
            <p className="pb-8 text-center text-xs text-ink/60">
              This page is confidential and intended solely for the named applicant.
            </p>
          </form>
        )}
      </div>
    </main>
  );
}