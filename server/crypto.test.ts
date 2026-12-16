import test from "node:test";
import assert from "node:assert/strict";
import {
  encryptBytes,
  decryptBytes,
  encryptText,
  decryptText,
} from "./crypto.js";

test("encrypted documents and text round trip and reject tampering", async () => {
  process.env.NODE_ENV = "test";
  const input = Buffer.from("private client material");
  const encrypted = await encryptBytes(input);
  assert.notDeepEqual(encrypted, input);
  assert.deepEqual(await decryptBytes(encrypted), input);
  encrypted[encrypted.length - 1] ^= 1;
  await assert.rejects(decryptBytes(encrypted));
  const text = await encryptText("privileged and confidential");
  assert.notEqual(text, "privileged and confidential");
  assert.equal(await decryptText(text), "privileged and confidential");
});
