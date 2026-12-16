import { strict as assert } from "node:assert";
import { test } from "node:test";
import { chunkText, retrieveChunks, terms } from "./retrieval";

test("chunkText returns bounded, overlapping passages with stable offsets", () => {
  const text = "Alpha section. ".repeat(150);
  const parts = chunkText(text, 300, 50);
  assert.ok(parts.length > 1);
  assert.ok(parts[0].text.length <= 300);
  assert.equal(parts[1].start, parts[0].end - 50);
});
test("retrieval prioritizes passages containing the query terms", () => {
  const docs = [
    {
      id: 1,
      name: "Lease.txt",
      text: "Payment is due every month. The agreement starts in June.",
    },
    {
      id: 2,
      name: "NDA.txt",
      text: "Confidential information must remain secret. The recipient shall not disclose trade secrets.",
    },
  ];
  const result = retrieveChunks(docs, "trade secrets confidentiality");
  assert.equal(result[0].documentId, 2);
  assert.match(result[0].text, /trade secrets/);
});
test("query term normalization removes common words", () => {
  assert.deepEqual(terms("What are the termination rights?"), [
    "termination",
    "rights",
  ]);
});
