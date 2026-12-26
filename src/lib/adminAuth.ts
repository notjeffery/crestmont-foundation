import crypto from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "cf_admin";
export const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 8; // 8 hours

function secret(): string {
  const s = process.env.INVITE_SECRET;
  if (!s || s.length < 32) throw new Error("INVITE_SECRET is missing or too short.");
  return s;
}

function sign(value: string): string {
  return crypto.createHmac("sha256", secret()).update(value).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function passwordMatches(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) throw new Error("ADMIN_PASSWORD is not set.");
  const hash = (s: string) => crypto.createHash("sha256").update(s).digest();
  return crypto.timingSafeEqual(hash(input), hash(expected));
}

export function createAdminToken(): string {
  const exp = Math.floor(Date.now() / 1000) + ADMIN_COOKIE_MAX_AGE;
  const body = `admin.${exp}`;
  return `${body}.${sign(body)}`;
}

export function verifyAdminToken(token?: string): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [role, exp, sig] = parts;
  if (role !== "admin") return false;
  if (!safeEqual(sig, sign(`${role}.${exp}`))) return false;
  return Number(exp) > Date.now() / 1000;
}

// Use inside route handlers and server components.
export function isAdmin(): boolean {
  try {
    return verifyAdminToken(cookies().get(ADMIN_COOKIE)?.value);
  } catch {
    return false;
  }
}