import { beforeYouApply, steps } from "./applicationSchema";

const MAX_CHILDREN = 10;

/** True for a real calendar date written as mm/dd/yyyy that is not in the future. */
export function isValidUsDate(value: string): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!m) return false;
  const month = Number(m[1]);
  const day = Number(m[2]);
  const year = Number(m[3]);
  if (year < 1900) return false;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return false;
  return date.getTime() <= Date.now();
}

/**
 * Server-side check that every required question was answered. Returns the name of
 * the first missing question, or null when the application is complete.
 * Mirrors the rules in applicationSchema.ts, so the form can't be bypassed.
 */
export function findMissingRequired(d: Record<string, string>): string | null {
  const have = (name: string) => (d[name] ?? "").trim() !== "";

  for (const c of beforeYouApply.certifications) {
    if (d[c.name] !== "Agreed") return "the five applicant certifications";
  }

  for (const s of steps) {
    for (const f of s.fields) {
      if (f.kind === "children") {
        if (d.hasDependentChildren !== "Yes") continue;
        const count = Math.min(Math.max(parseInt(d.childCount ?? "", 10) || 0, 0), MAX_CHILDREN);
        for (let n = 1; n <= count; n++) {
          for (const suffix of ["Name", "Age", "Relationship", "SupportRequested", "ImmediateRisk", "TaxStatus"]) {
            if (!have(`child${n}${suffix}`)) return `the details for Child ${n}`;
          }
        }
        continue;
      }

      if (f.kind === "group") {
        for (const sub of f.fields) {
          if (sub.required && !have(sub.name)) return sub.label;
        }
        continue;
      }

      if (f.dependsOn && d[f.dependsOn.name] !== f.dependsOn.value) continue;
      if (f.required && !have(f.name)) return f.label;
      if (f.kind === "date" && have(f.name) && !isValidUsDate(d[f.name])) {
        return `${f.label} (enter a real date as mm/dd/yyyy)`;
      }
    }
  }

  return null;
}
