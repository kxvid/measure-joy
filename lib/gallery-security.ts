import "server-only";
import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

// 60 random bits, grouped for typing on a phone. Never store the shareable text.
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function key(value: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(value, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, result) =>
      error ? reject(error) : resolve(result),
    );
  });
}

export async function newGalleryPassword() {
  const code = Array.from({ length: 12 }, () => alphabet[randomInt(alphabet.length)]).join("");
  const salt = randomBytes(16);
  const digest = await key(code, salt);
  return {
    password: [code.slice(0, 4), code.slice(4, 8), code.slice(8)].join("-"),
    passwordHash: ["s1", salt.toString("hex"), digest.toString("hex")].join("."),
  };
}

export async function verifyGalleryPassword(password: string, passwordHash: string) {
  const encoded = /^s1\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(passwordHash);
  if (!encoded || password.length > 128) return false;
  const normalized = password.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{12}$/.test(normalized)) return false;
  const digest = await key(normalized, Buffer.from(encoded[1], "hex"));
  return timingSafeEqual(digest, Buffer.from(encoded[2], "hex"));
}
