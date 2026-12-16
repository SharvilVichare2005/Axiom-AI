// An HTTP chunk can end inside a JSON object or a multi-byte character.
export async function* readJsonLines<T>(response: Response): AsyncGenerator<T> {
  if (!response.body) throw new Error("Empty response.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (pending + value).split("\n");
      pending = lines.pop() || "";
      for (const line of lines) {
        if (line.trim()) yield JSON.parse(line) as T;
      }
    }
    if (pending.trim()) yield JSON.parse(pending) as T;
  } finally {
    await reader.cancel().catch(() => {});
  }
}
