import crypto from "crypto";

// AES-256-GCM. The key lives only in the SSN_ENCRYPTION_KEY environment variable.
function getKey(): Buffer {
  const hex = process.env.SSN_ENCRYPTION_KEY || "";
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error("SSN_ENCRYPTION_KEY must be 64 hex characters.");
  }
  return Buffer.from(hex, "hex");
}

export function digitsOnly(value: string): string {
  return String(value || "").replace(/\D/g, "");
}

export function isValidSsn(value: string): boolean {
  const d = digitsOnly(value);
  if (d.length !== 9) return false;
  const area = d.slice(0, 3);
  const group = d.slice(3, 5);
  const serial = d.slice(5);
  if (area === "000" || area === "666" || area[0] === "9") return false;
  if (group === "00" || serial === "0000") return false;
  return true;
}

export function ssnLast4(value: string): string {
  return digitsOnly(value).slice(-4);
}

export function encryptSsn(value: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(digitsOnly(value), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    iv.toString("base64"),
    tag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

export function decryptSsn(payload: string): string {
  const [version, iv, tag, data] = String(payload || "").split(":");
  if (version !== "v1" || !iv || !tag || !data) {
    throw new Error("Unreadable SSN record.");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getKey(),
    Buffer.from(iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(data, "base64")),
    decipher.final(),
  ]);
  return plain.toString("utf8");
}