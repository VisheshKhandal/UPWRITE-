import crypto from "node:crypto";
import { AppError } from "./AppError";

const base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export const randomBase32 = (length = 32) => {
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (byte) => base32Alphabet[byte % base32Alphabet.length]).join("");
};

const decodeBase32 = (value: string) => {
  const clean = value.replace(/=+$/, "").toUpperCase();
  let bits = "";
  for (const char of clean) {
    const index = base32Alphabet.indexOf(char);
    if (index < 0) throw new AppError("Invalid authenticator secret", 400);
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes = bits.match(/.{1,8}/g)?.filter((chunk) => chunk.length === 8).map((chunk) => parseInt(chunk, 2)) ?? [];
  return Buffer.from(bytes);
};

export const generateTotp = (secret: string, step = Math.floor(Date.now() / 30000)) => {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac("sha1", decodeBase32(secret)).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  return ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
};

export const verifyTotp = (secret: string, token: string) => {
  const normalized = token.replace(/\s/g, "");
  if (!/^\d{6}$/.test(normalized)) return false;
  const step = Math.floor(Date.now() / 30000);
  // -1, 0, +1 window (±30 seconds clock skew allow karta hai)
  return [-1, 0, 1].some((window) => generateTotp(secret, step + window) === normalized);
};