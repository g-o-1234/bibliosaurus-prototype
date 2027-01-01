import crypto from "node:crypto";

export const SCRYPT_ALGORITHM = "scrypt-v1" as const;
export const SCRYPT_PARAMS = {
  N: 16384,
  r: 8,
  p: 1,
  keyLen: 64,
  maxmem: 64 * 1024 * 1024,
} as const;

export type StoredPasswordHash = {
  algorithm: typeof SCRYPT_ALGORITHM;
  salt: string;
  hash: string;
  paramsN: number;
  paramsR: number;
  paramsP: number;
};

function scryptAsync(
  password: string,
  salt: Buffer,
  keyLen: number,
  options: { N: number; r: number; p: number; maxmem: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keyLen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

/**
 * Hashes a plaintext password using scrypt with a unique random 16-byte salt.
 * Never returns or logs the plaintext password.
 */
export async function hashPassword(password: string): Promise<StoredPasswordHash> {
  if (typeof password !== "string" || password.length === 0) {
    throw new Error("Password must not be empty.");
  }
  const saltBuf = crypto.randomBytes(16);
  const derived = await scryptAsync(password.normalize("NFKC"), saltBuf, SCRYPT_PARAMS.keyLen, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_PARAMS.maxmem,
  });

  return {
    algorithm: SCRYPT_ALGORITHM,
    salt: saltBuf.toString("base64url"),
    hash: derived.toString("base64url"),
    paramsN: SCRYPT_PARAMS.N,
    paramsR: SCRYPT_PARAMS.r,
    paramsP: SCRYPT_PARAMS.p,
  };
}

/**
 * Verifies a plaintext password against a stored scrypt hash in constant time.
 */
export async function verifyPassword(
  password: string,
  stored: StoredPasswordHash | null | undefined,
): Promise<boolean> {
  if (!stored || stored.algorithm !== SCRYPT_ALGORITHM) return false;
  if (typeof password !== "string" || password.length === 0) return false;
  if (
    !stored.salt ||
    !stored.hash ||
    !Number.isInteger(stored.paramsN) ||
    !Number.isInteger(stored.paramsR) ||
    !Number.isInteger(stored.paramsP) ||
    stored.paramsN < 16384 ||
    stored.paramsN > 131072 ||
    stored.paramsR < 8 ||
    stored.paramsR > 32 ||
    stored.paramsP < 1 ||
    stored.paramsP > 4
  ) {
    return false;
  }

  let saltBuf: Buffer;
  let expectedBuf: Buffer;
  try {
    saltBuf = Buffer.from(stored.salt, "base64url");
    expectedBuf = Buffer.from(stored.hash, "base64url");
  } catch {
    return false;
  }
  if (saltBuf.length < 16 || expectedBuf.length < 32) return false;

  try {
    const derived = await scryptAsync(password.normalize("NFKC"), saltBuf, expectedBuf.length, {
      N: stored.paramsN,
      r: stored.paramsR,
      p: stored.paramsP,
      maxmem: SCRYPT_PARAMS.maxmem,
    });
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

/**
 * Generates an opaque CSPRNG session token for child logins.
 * Return the raw token once to the client (held in memory) and persist only its SHA-256 hash.
 */
export function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashSessionToken(rawToken) };
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}
