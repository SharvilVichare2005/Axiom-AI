import { z } from "zod";
const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  HOST: z.string().default("127.0.0.1"),
  DATA_DIR: z.string().default("./data"),
  UPLOAD_DIR: z.string().default("./data/uploads"),
  DATABASE_PATH: z.string().default("./data/axiom.sqlite"),
  DATA_ENCRYPTION_KEY: z.string().optional(),
  BOOTSTRAP_SECRET: z.string().optional(),
  OLLAMA_BASE_URL: z.string().url().default("http://127.0.0.1:11434"),
  // Keep model selection external so local tests do not alter production defaults.
  OLLAMA_MODEL: z.string().min(1).max(120).default("llama3.1:latest"),
  // Use a larger instruction model for drafting while keeping the smaller
  // general model available for review and chat on constrained machines.
  OLLAMA_DRAFT_MODEL: z.string().min(1).max(120).default("qwen2.5:7b-instruct"),
  OLLAMA_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(30_000)
    .max(900_000)
    .default(300_000),
  // -1 lets Ollama choose automatically; 0 forces CPU inference.
  OLLAMA_NUM_GPU: z.coerce.number().int().min(-1).max(128).default(-1),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(50).default(20),
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
  SCAN_UPLOADS: z.enum(["disabled", "required"]).default("disabled"),
  CLAMAV_HOST: z.string().optional(),
  CLAMAV_PORT: z.coerce.number().int().min(1).max(65535).default(3310),
});
export type AppConfig = z.infer<typeof envSchema>;
export function loadConfig(): AppConfig {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success)
    throw new Error(
      `Invalid application configuration: ${parsed.error.issues.map((i) => i.path.join(".") + ": " + i.message).join("; ")}`,
    );
  const c = parsed.data;
  if (c.NODE_ENV === "production") {
    if (
      !c.DATA_ENCRYPTION_KEY ||
      !/^[a-f0-9]{64}$/i.test(c.DATA_ENCRYPTION_KEY)
    )
      throw new Error("Production requires a 32-byte hex DATA_ENCRYPTION_KEY.");
    if (!c.BOOTSTRAP_SECRET || c.BOOTSTRAP_SECRET.length < 32)
      throw new Error(
        "Production requires a BOOTSTRAP_SECRET of at least 32 characters.",
      );
    if (c.HOST === "127.0.0.1")
      throw new Error(
        "Production containers must set HOST=0.0.0.0 behind a trusted TLS proxy.",
      );
    if (c.SCAN_UPLOADS !== "required" || !c.CLAMAV_HOST)
      throw new Error(
        "Production requires SCAN_UPLOADS=required and CLAMAV_HOST.",
      );
  }
  return c;
}
