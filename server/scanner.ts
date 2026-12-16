import net from "node:net";

export async function scanUpload(buffer: Buffer): Promise<void> {
  if (process.env.SCAN_UPLOADS !== "required") return;
  const host = process.env.CLAMAV_HOST,
    port = Number(process.env.CLAMAV_PORT || 3310);
  if (!host)
    throw new Error("Upload malware scanner is required but not configured.");
  await new Promise<void>((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let response = "";
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve();
    };
    const timer = setTimeout(
      () => finish(new Error("Malware scan timed out.")),
      30000,
    );
    socket.on("connect", () => {
      socket.write(Buffer.from("zINSTREAM\0"));
      const chunkSize = 64 * 1024;
      for (let offset = 0; offset < buffer.length; offset += chunkSize) {
        const chunk = buffer.subarray(
          offset,
          Math.min(buffer.length, offset + chunkSize),
        );
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        socket.write(size);
        socket.write(chunk);
      }
      socket.write(Buffer.alloc(4));
    });
    socket.on("data", (chunk) => {
      response += chunk.toString("utf8");
      if (response.includes("\0") || response.includes("\n")) {
        clearTimeout(timer);
        if (response.includes("FOUND"))
          finish(
            new Error(
              "The uploaded file was quarantined by the malware scanner.",
            ),
          );
        else if (response.includes("OK")) finish();
        else
          finish(new Error("The malware scanner returned an unknown result."));
      }
    });
    socket.on("error", () => {
      clearTimeout(timer);
      finish(new Error("The malware scanner is unavailable."));
    });
    socket.on("close", () => {
      clearTimeout(timer);
      if (!settled)
        finish(new Error("The malware scanner closed without a result."));
    });
  });
}
