import crypto from "crypto";
import { getEnv } from "@/config/env";

/**
 * Server-side AES-256-GCM encryption for employee face verification templates.
 * Raw camera frames are NEVER stored; only encrypted numeric descriptor vectors
 * are persisted in the restricted BiometricEnrollment collection.
 */

function deriveEncryptionKey(): Buffer {
  const rawSecret =
    process.env.BIOMETRIC_ENCRYPTION_KEY?.trim() || getEnv().AUTH_SECRET;
  return crypto
    .createHash("sha256")
    .update(`ozorko-biometric-v1:${rawSecret}`)
    .digest();
}

export function encryptBiometricVector(vector: number[]): {
  ciphertext: string;
  iv: string;
  authTag: string;
} {
  const key = deriveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const payload = Buffer.from(JSON.stringify(vector), "utf8");
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
  };
}

export function decryptBiometricVector(stored: {
  ciphertext: string;
  iv: string;
  authTag: string;
}): number[] {
  const key = deriveEncryptionKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(stored.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(stored.authTag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(stored.ciphertext, "base64")),
    decipher.final(),
  ]);
  const parsed = JSON.parse(decrypted.toString("utf8"));
  if (!Array.isArray(parsed)) {
    throw new Error("Corrupted biometric template.");
  }
  return parsed as number[];
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
