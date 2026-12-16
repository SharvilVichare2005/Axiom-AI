import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, open, readFile } from "node:fs/promises";
import path from "node:path";

const marker = "enc:v1:";
let cachedKey: Buffer | undefined;
async function dataKey(): Promise<Buffer> {
  if (cachedKey) return cachedKey;
  const configured = process.env.DATA_ENCRYPTION_KEY;
  if (configured) {
    if (!/^[a-f0-9]{64}$/i.test(configured))
      throw new Error("DATA_ENCRYPTION_KEY must be 64 hexadecimal characters.");
    cachedKey = Buffer.from(configured, "hex");
    return cachedKey;
  }
  if (process.env.NODE_ENV === "production")
    throw new Error("DATA_ENCRYPTION_KEY is required in production.");
  const dir = path.resolve(process.env.DATA_DIR || "./data");
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, ".encryption-key");
  try {
    cachedKey = await readFile(file);
  } catch {
    const key = randomBytes(32);
    try {
      const handle = await open(file, "wx", 0o600);
      await handle.writeFile(key);
      await handle.close();
      cachedKey = key;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      cachedKey = await readFile(file);
    }
  }
  if (cachedKey.length !== 32)
    throw new Error("Local encryption key has an invalid length.");
  return cachedKey;
}
export async function encryptText(value: string): Promise<string> {
  const key = await dataKey(),
    iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return (
    marker + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64")
  );
}
export async function decryptText(value: string): Promise<string> {
  if (!value.startsWith(marker))
    throw new Error("Stored text is not encrypted with a supported key.");
  const data = Buffer.from(value.slice(marker.length), "base64");
  if (data.length < 29) throw new Error("Encrypted text is corrupt.");
  const key = await dataKey(),
    iv = data.subarray(0, 12),
    tag = data.subarray(12, 28),
    body = data.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString(
    "utf8",
  );
}
export async function encryptBytes(value: Buffer): Promise<Buffer> {
  const key = await dataKey(),
    iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(value), cipher.final()]);
  return Buffer.concat([Buffer.from("AXM1"), iv, cipher.getAuthTag(), body]);
}
export async function decryptBytes(value: Buffer): Promise<Buffer> {
  if (value.length < 32 || value.subarray(0, 4).toString() !== "AXM1")
    throw new Error("Stored document is not encrypted with a supported key.");
  const key = await dataKey(),
    iv = value.subarray(4, 16),
    tag = value.subarray(16, 32),
    body = value.subarray(32);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]);
}
