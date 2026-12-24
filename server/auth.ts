import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type Database from "better-sqlite3";
import { z } from "zod";
import { renderMail, verificationMinutes, type VerificationMailer } from "./verification-mail.js";

function scrypt(
  password: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCallback(password, salt, keyLength, options, (error, key) => {
      if (error) reject(error);
      else resolve(key as Buffer);
    }),
  );
}
const SESSION_COOKIE = "axiom_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const PASSWORD_BYTES = 64;
const PASSWORD_COST = 16384;
const PASSWORD_BLOCK_SIZE = 8;
const PASSWORD_PARALLELISM = 1;

export type WorkspaceRole = "owner" | "admin" | "member";

export interface AuthPrincipal {
  userId: number;
  workspaceId: number;
  workspaceSlug: string;
  email: string;
  role: WorkspaceRole;
  sessionId: string;
  /** Stored digest used only by this module's CSRF check. */
  csrfHash: string;
}

export interface AuthRequest extends Request {
  auth?: AuthPrincipal;
}

export interface AuthOptions {
  productionAccess?: { adminEmails: string[] };
  mailer: VerificationMailer;
  /** Secret is required to enable the one-time bootstrap route. */
  bootstrapSecret?: string;
  /** Defaults to AUTH_BOOTSTRAP_SECRET. */
  bootstrapSecretEnv?: string;
  /** Defaults to 7 days. */
  sessionTtlSeconds?: number;
  /** Override secure-cookie detection; defaults to NODE_ENV === 'production'. */
  secureCookies?: boolean;
  /** Optional IP-based limiter for login and bootstrap routes. */
  rateLimit?: RequestHandler;
  /** Enable the seeded one-click demo session only in non-production deployments. */
  allowDemoSession?: boolean;
}

export interface LoginRateLimiter {
  middleware: RequestHandler;
  clear(key: string): void;
}

export interface InvitationInput {
  email: string;
  role: "admin" | "member";
}

const bootstrapSchema = z
  .object({
    workspaceName: z.string().trim().min(1).max(120),
    workspaceSlug: z
      .string()
      .trim()
      .min(2)
      .max(48)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    displayName: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(254),
    password: z.string().min(12).max(256),
  })
  .strict();

const loginSchema = z
  .object({
    portal: z.enum(["user", "admin"]).default("user"),
    workspaceSlug: z
      .string()
      .trim()
      .min(2)
      .max(48)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(256),
  })
  .strict();

const registrationSchema = z
  .object({
    portal: z.enum(["user", "admin"]).default("user"),
    workspaceName: z.string().trim().min(1).max(120),
    workspaceSlug: z
      .string()
      .trim()
      .min(2)
      .max(48)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    displayName: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(254),
    password: z
      .string()
      .min(12)
      .max(256)
      .regex(/[a-z]/, "Password must contain a lowercase letter.")
      .regex(/[A-Z]/, "Password must contain an uppercase letter.")
      .regex(/[0-9]/, "Password must contain a digit.")
      .regex(/[^A-Za-z0-9]/, "Password must contain a symbol."),
  })
  .strict();

const invitationSchema = z
  .object({
    sendEmail: z.boolean().default(false),
    email: z.string().trim().email().max(254),
    role: z.enum(["admin", "member"]),
  })
  .strict();
const invitationAcceptSchema = z
  .object({
    token: z.string().regex(/^[A-Za-z0-9_-]{40,100}$/),
    displayName: z.string().trim().min(1).max(120),
    password: z
      .string()
      .min(12)
      .max(256)
      .regex(/[a-z]/, "Password must contain a lowercase letter.")
      .regex(/[A-Z]/, "Password must contain an uppercase letter.")
      .regex(/[0-9]/, "Password must contain a digit.")
      .regex(/[^A-Za-z0-9]/, "Password must contain a symbol."),
  })
  .strict();

export interface BootstrapOwnerInput {
  workspaceName: string;
  workspaceSlug: string;
  displayName: string;
  email: string;
  password: string;
}

/** Idempotently adds the workspace identity and opaque session tables. */
export function initializeAuthSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('owner','admin','member')),
      disabled_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id, email)
    );
    CREATE TABLE IF NOT EXISTS email_verifications (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE,
      sent_at INTEGER NOT NULL,
      verified_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      hash TEXT NOT NULL UNIQUE,
      csrf TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS invitations (
      id TEXT PRIMARY KEY,
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','member')),
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      accepted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS invitations_workspace_idx ON invitations(workspace_id, expires_at);
    CREATE TABLE IF NOT EXISTS workspace_admin_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      actor_user_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS workspace_admin_events_idx ON workspace_admin_events(workspace_id, id DESC);
  `);
  const userColumns = db.prepare("PRAGMA table_info(users)").all() as { name: string }[];
  if (!userColumns.some(c=>c.name==="blocked_at")) db.exec("ALTER TABLE users ADD COLUMN blocked_at TEXT");
  if (!userColumns.some((column) => column.name === "disabled_at"))
    db.exec("ALTER TABLE users ADD COLUMN disabled_at TEXT");
}

function digest(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function equalHex(left: string, right: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right))
    return false;
  return timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = (await scrypt(password, salt, PASSWORD_BYTES, {
    N: PASSWORD_COST,
    r: PASSWORD_BLOCK_SIZE,
    p: PASSWORD_PARALLELISM,
    maxmem: 64 * 1024 * 1024,
  })) as Buffer;
  return `scrypt$${PASSWORD_COST}$${PASSWORD_BLOCK_SIZE}$${PASSWORD_PARALLELISM}$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

async function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  const [algorithm, n, r, p, saltText, expectedText, extra] =
    encoded.split("$");
  const cost = Number(n);
  const blockSize = Number(r);
  const parallelism = Number(p);
  if (
    algorithm !== "scrypt" ||
    extra !== undefined ||
    !Number.isInteger(cost) ||
    cost < 16384 ||
    cost > 262144 ||
    !Number.isInteger(blockSize) ||
    blockSize < 1 ||
    blockSize > 16 ||
    !Number.isInteger(parallelism) ||
    parallelism < 1 ||
    parallelism > 4
  )
    return false;
  try {
    const salt = Buffer.from(saltText, "base64url");
    const expected = Buffer.from(expectedText, "base64url");
    if (salt.length !== 16 || expected.length !== PASSWORD_BYTES) return false;
    const actual = (await scrypt(password, salt, expected.length, {
      N: cost,
      r: blockSize,
      p: parallelism,
      maxmem: 64 * 1024 * 1024,
    })) as Buffer;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/** Creates the first workspace owner only; returns false once any user exists. */
export async function bootstrapOwner(
  db: Database.Database,
  input: BootstrapOwnerInput,
): Promise<boolean> {
  const parsed = bootstrapSchema.safeParse(input);
  if (!parsed.success) throw new TypeError("Invalid owner bootstrap input.");
  const passwordHash = await hashPassword(parsed.data.password);
  return db
    .transaction(() => {
      const existing = db
        .prepare("SELECT COUNT(*) AS count FROM users")
        .get() as { count: number };
      if (existing.count !== 0) return false;
      const now = new Date().toISOString();
      const workspace = db
        .prepare("INSERT INTO workspaces(name,slug,created_at) VALUES(?,?,?)")
        .run(parsed.data.workspaceName, parsed.data.workspaceSlug, now);
      db.prepare(
        "INSERT INTO users(workspace_id,email,display_name,password_hash,role,created_at) VALUES(?,?,?,?,?,?)",
      ).run(
        workspace.lastInsertRowid,
        parsed.data.email.toLowerCase(),
        parsed.data.displayName,
        passwordHash,
        "owner",
        now,
      );
      return true;
    })
    .immediate();
}

function cookieValue(req: Request): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== SESSION_COOKIE)
      continue;
    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function setSessionCookie(
  res: Response,
  token: string,
  expiresAt: number,
  secure: boolean,
): void {
  const maxAge = Math.max(0, expiresAt - Math.floor(Date.now() / 1000));
  res.append(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}; Expires=${new Date(expiresAt * 1000).toUTCString()}${secure ? "; Secure" : ""}`,
  );
}

function clearSessionCookie(res: Response, secure: boolean): void {
  res.append(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure ? "; Secure" : ""}`,
  );
}

function getBootstrapSecret(options: AuthOptions): string | undefined {
  return (
    options.bootstrapSecret ??
    process.env[options.bootstrapSecretEnv ?? "AUTH_BOOTSTRAP_SECRET"]
  );
}

/** Looks up the cookie's opaque bearer token by its SHA-256 digest. */
export function findSession(
  db: Database.Database,
  token: string,
): AuthPrincipal | undefined {
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) return undefined;
  const row = db
    .prepare(
      `SELECT s.id AS sessionId, s.csrf AS csrfHash, s.expires_at AS expiresAt,
      u.id AS userId, u.workspace_id AS workspaceId, u.email, u.role, w.slug AS workspaceSlug
    FROM sessions s JOIN users u ON u.id=s.user_id JOIN workspaces w ON w.id=u.workspace_id
    WHERE s.hash=? AND u.disabled_at IS NULL AND u.blocked_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM email_verifications WHERE user_id=u.id AND verified_at IS NULL)`,
    )
    .get(digest(token)) as (AuthPrincipal & { expiresAt: number }) | undefined;
  if (!row || row.expiresAt <= Math.floor(Date.now() / 1000)) {
    if (row) db.prepare("DELETE FROM sessions WHERE id=?").run(row.sessionId);
    return undefined;
  }
  return {
    userId: row.userId,
    workspaceId: row.workspaceId,
    workspaceSlug: row.workspaceSlug,
    email: row.email,
    role: row.role,
    sessionId: row.sessionId,
    csrfHash: row.csrfHash,
  };
}

/** Requires a valid session and attaches the principal to req.auth. */
export function requireAuth(db: Database.Database): RequestHandler {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const token = cookieValue(req);
    const principal = token ? findSession(db, token) : undefined;
    if (!principal)
      return res.status(401).json({ error: "Authentication required." });
    // Bind private requests to the session this tab opened, including reads.
    const csrf = req.get("x-csrf-token") ?? "";
    if (!equalHex(csrf, principal.csrfHash))
      return res.status(403).json({ error: "A valid CSRF token is required." });
    req.auth = principal;
    next();
  };
}

/** Use after requireAuth when a handler needs to restrict access by workspace role. */
export function requireRole(...roles: WorkspaceRole[]): RequestHandler {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.auth)
      return res.status(401).json({ error: "Authentication required." });
    if (!roles.includes(req.auth.role))
      return res.status(403).json({ error: "Insufficient workspace role." });
    next();
  };
}

/** Mounts one-time bootstrap and login/logout/session endpoints under /api/auth by default. */
export function mountAuthRoutes(
  app: import("express").Express,
  db: Database.Database,
  options: AuthOptions,
): void {
  initializeAuthSchema(db);
  const secure = options.secureCookies ?? process.env.NODE_ENV === "production";
  const ttl = options.sessionTtlSeconds ?? SESSION_TTL_SECONDS;
  if (!Number.isInteger(ttl) || ttl < 300 || ttl > 60 * 60 * 24 * 30)
    throw new Error("sessionTtlSeconds must be between 5 minutes and 30 days.");
  const base = "/api/auth";
  const loginLimiter =
    options.rateLimit ??
    ((_req: Request, _res: Response, next: NextFunction) => next());

  app.post(
    `${base}/bootstrap`,
    loginLimiter,
    async (req: Request, res: Response) => {
      const secret = getBootstrapSecret(options);
      const provided = req.get("x-bootstrap-secret") ?? "";
      if (
        !secret ||
        Buffer.byteLength(secret) !== Buffer.byteLength(provided) ||
        !timingSafeEqual(Buffer.from(secret), Buffer.from(provided))
      ) {
        return res.status(404).json({ error: "Not found." });
      }
      const parsed = bootstrapSchema.safeParse(req.body);
      if (!parsed.success)
        return res
          .status(400)
          .json({
            error:
              "Provide a valid workspace name and slug, display name, email, and password of at least 12 characters.",
          });
      try {
        if (!(await bootstrapOwner(db, parsed.data)))
          return res
            .status(409)
            .json({ error: "Bootstrap has already been completed." });
        return res
          .status(201)
          .json({
            ok: true,
            message: "Workspace owner created. Sign in to start a session.",
          });
      } catch (error) {
        if (
          error instanceof Error &&
          /UNIQUE constraint failed/.test(error.message)
        )
          return res
            .status(409)
            .json({ error: "Workspace slug or email is already in use." });
        return res.status(500).json({ error: "Bootstrap failed." });
      }
    },
  );

  const mailer = options.mailer;
  const nowSeconds = () => Math.floor(Date.now() / 1000);
  // Create the pending record inside the same transaction as the account.
  function startVerification(userId: number) {
    const token = randomBytes(32).toString("base64url");
    db.prepare("INSERT OR REPLACE INTO email_verifications(user_id,token_hash,sent_at) VALUES(?,?,?)")
      .run(userId, digest(token), nowSeconds());
    return token;
  }

  type Recipient = { email: string; workspaceSlug: string; role: WorkspaceRole };
  async function deliver(res: Response, user: Recipient, token: string, portal: "admin" | "user") {
    const details = { verificationRequired: true, delivery: user.workspaceSlug === "axiom-preview" ? "preview" : mailer.mode, user, portal };
    try {
      await mailer.send({ email: user.email, workspaceSlug: user.workspaceSlug, token, portal });
      return res.status(202).json(details);
    } catch {
      db.prepare("UPDATE email_verifications SET sent_at=0,token_hash=NULL WHERE token_hash=?").run(digest(token));
      return res.status(503).json({ ...details, error: "Your account is pending. Email delivery failed. Request another link or contact the workspace operator." });
    }
  }

  function newSession(row: Recipient & { userId: number; workspaceId: number }) {
    const token = randomBytes(32).toString("base64url");
    const csrfToken = randomBytes(32).toString("base64url");
    const expiresAt = Math.floor(Date.now() / 1000) + ttl;
    const sessionId = randomBytes(18).toString("base64url");
    const stableCsrfToken = digest(csrfToken);
    db.prepare(
      "INSERT INTO sessions(id,user_id,hash,csrf,expires_at,created_at) VALUES(?,?,?,?,?,?)",
    ).run(
      sessionId,
      row.userId,
      digest(token),
      stableCsrfToken,
      expiresAt,
      new Date().toISOString(),
    );
    db.prepare("INSERT INTO workspace_admin_events(workspace_id,actor_user_id,action,target,created_at) VALUES(?,?,?,?,?)")
      .run(row.workspaceId,row.userId,"login_success",row.email,new Date().toISOString());
    return { token, body: {
      user: {
        id: row.userId,
        workspaceId: row.workspaceId,
        workspaceSlug: row.workspaceSlug,
        email: row.email,
        role: row.role,
      },
      csrfToken: stableCsrfToken,
      expiresAt,
    } };
  }

  function sendSession(res: Response, session: ReturnType<typeof newSession>) {
    setSessionCookie(res, session.token, session.body.expiresAt, secure);
    return res.set("Cache-Control", "no-store").json(session.body);
  }

  app.post(base + "/verify-email", loginLimiter, (req: Request, res: Response) => {
    const value = req.body?.token;
    if (typeof value !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value))
      return res.status(400).json({ error: "Invalid verification link." });
    const verified = db.transaction(() => {
      const now = nowSeconds();
      const row = db.prepare(
        "UPDATE email_verifications SET verified_at=coalesce(verified_at,?),token_hash=NULL " +
        "WHERE token_hash=? AND sent_at>? " +
        "AND user_id IN (SELECT id FROM users WHERE disabled_at IS NULL AND blocked_at IS NULL) RETURNING user_id"
      ).get(now, digest(value), now - verificationMinutes * 60) as { user_id: number } | undefined;
      if (!row) return;
      const user = db.prepare(
        "SELECT u.id AS userId,u.workspace_id AS workspaceId,u.email,w.slug AS workspaceSlug,u.role " +
        "FROM users u JOIN workspaces w ON w.id=u.workspace_id WHERE u.id=?"
      ).get(row.user_id) as Recipient & { userId: number; workspaceId: number };
      // The one-time link and the new session commit together.
      return newSession(user);
    }).immediate();
    if (!verified) return res.status(410).json({ error: "This link expired or was already used. Sign in to request another link if needed." });
    return sendSession(res, verified);
  });

  app.post(
    [base + "/login", base + "/resend-verification"],
    loginLimiter,
    async (req: Request, res: Response) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success)
        return res
          .status(400)
          .json({
            error: "Provide a valid workspace slug, email, and password.",
          });
      const row = db
        .prepare(
          `SELECT u.id AS userId, u.workspace_id AS workspaceId, u.email, u.role,
      u.password_hash AS passwordHash, w.slug AS workspaceSlug FROM users u JOIN workspaces w ON w.id=u.workspace_id
      WHERE w.slug=? AND u.email=? AND u.disabled_at IS NULL`,
        )
        .get(parsed.data.workspaceSlug, parsed.data.email.toLowerCase()) as
        | {
            userId: number;
            workspaceId: number;
            email: string;
            role: WorkspaceRole;
            passwordHash: string;
            workspaceSlug: string;
          }
        | undefined;
      // Do equivalent scrypt work for unknown users to reduce account enumeration by timing.
      const passwordOk = row
        ? await verifyPassword(parsed.data.password, row.passwordHash)
        : await verifyPassword(
            parsed.data.password,
            await hashPassword("invalid-login-timing-placeholder"),
          );
      const allowed=row && db.prepare("SELECT 1 FROM users WHERE id=? AND disabled_at IS NULL AND blocked_at IS NULL AND password_hash=?").get(row.userId,row.passwordHash);
      if(row && req.path===base+"/login"){
        const action=!allowed?"login_blocked":!passwordOk?"login_failed":parsed.data.portal===(row.role==="member"?"admin":"user")?"login_wrong_portal":"login_requested";
        db.prepare("INSERT INTO workspace_admin_events(workspace_id,actor_user_id,action,target,created_at) VALUES(?,?,?,?,?)")
          .run(row.workspaceId,row.userId,action,row.email,new Date().toISOString());
      }
      if (!row || !passwordOk || !allowed)
        return res
          .status(401)
          .json({ error: "Invalid workspace, email, or password." });
      if (parsed.data.portal === "user" && row.role !== "member")
        return res.status(403).json({ error: "This is an administrator account. Please sign in through the Admin portal.", requiredPortal: "admin" });
      if (parsed.data.portal === "admin" && row.role === "member")
        return res.status(403).json({ error: "This account has member access. Choose the User portal.", requiredPortal: "user" });
      const pending = db.prepare("SELECT sent_at FROM email_verifications WHERE user_id=? AND verified_at IS NULL")
        .get(row.userId) as { sent_at: number } | undefined;
      const resending = req.path === base + "/resend-verification";
      if (pending) {
        const user = { email: row.email, workspaceSlug: row.workspaceSlug, role: row.role };
        const portal = parsed.data.portal ?? "user";
        const wait = Math.max(0, pending.sent_at + 60 - nowSeconds());
        const details = { verificationRequired: true, delivery: user.workspaceSlug === "axiom-preview" ? "preview" : mailer.mode, user, portal };
        if (!resending) return res.status(403).json({ ...details, error: "Verify your email before signing in." });
        if (wait) return res.status(429).set("Retry-After", String(wait)).json({ ...details, error: "Please wait " + wait + " seconds before requesting another link." });
        const replacement = startVerification(row.userId);
        return deliver(res, user, replacement, portal);
      }
      if (options.productionAccess && row.role !== "member") {
        // Keep existing verification and sessions intact during this login.
        const token = randomBytes(32).toString("base64url");
        const now = nowSeconds();
        const challenge = db.prepare(
          "INSERT INTO email_verifications(user_id,token_hash,sent_at,verified_at) VALUES(?,?,?,?) " +
          "ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash,sent_at=excluded.sent_at " +
          "WHERE verified_at IS NOT NULL AND (token_hash IS NULL OR sent_at <= ?)"
        ).run(row.userId,digest(token),now,now,now-60);
        if (!challenge.changes) return res.status(429).json({error:"Check your inbox or retry in one minute."});
        return deliver(res,{email:row.email,workspaceSlug:row.workspaceSlug,role:row.role},token,"admin");
      }
      if (resending) return res.status(409).json({ error: "This account is already active. Sign in with your password." });
      return sendSession(res, newSession(row));
    },
  );

  app.post(
    base + "/demo",
    (req: Request, res: Response) => {
      if (!options.allowDemoSession) return res.sendStatus(404);
      const ws = db.prepare("SELECT id,slug FROM workspaces WHERE slug='axiom-preview'").get() as
        { id: number; slug: string } | undefined;
      if (!ws) return res.status(404).json({ error: "Preview unavailable." });
      const role = req.body?.portal === "admin" ? "owner" : "member";
      const user = db.prepare(
        "SELECT id,email,display_name,role FROM users WHERE workspace_id=? AND password_hash='!preview' AND role=? AND disabled_at IS NULL",
      ).get(ws.id, role) as { id: number; email: string; display_name: string; role: WorkspaceRole } | undefined;
      if (!user) return res.status(404).json({ error: "Preview account unavailable." });
      const now = new Date().toISOString();
      const token = randomBytes(32).toString("base64url");
      const csrfToken = randomBytes(32).toString("base64url");
      const expiresAt = Math.floor(Date.now() / 1000) + ttl;
      const sessionId = randomBytes(18).toString("base64url");
      const stableCsrfToken = digest(csrfToken);

      db.prepare(
        "INSERT INTO sessions(id, user_id, hash, csrf, expires_at, created_at) VALUES(?,?,?,?,?,?)",
      ).run(sessionId, user.id, digest(token), stableCsrfToken, expiresAt, now);

      setSessionCookie(res, token, expiresAt, secure);

      return res.json({
        user: {
          id: user.id,
          workspaceId: ws.id,
          workspaceSlug: ws.slug,
          email: user.email,
          role: user.role,
          displayName: user.display_name,
        },
        csrfToken: stableCsrfToken,
        expiresAt,
      });
    },
  );

  app.post(
    `${base}/register`,
    loginLimiter,
    async (req: Request, res: Response) => {
      const parsed = registrationSchema.safeParse(req.body);
      if (!parsed.success)
        return res.status(400).json({
          error:
            "Provide a workspace name, valid workspace slug, your name, email, and a password of at least 12 characters with upper/lowercase letters, a number, and a symbol.",
        });

      const input = parsed.data;
      const signupRole: WorkspaceRole = input.portal === "admin" ? "admin" : "member";
      if (signupRole==="admin" && options.productionAccess &&
          !options.productionAccess.adminEmails.includes(input.email.toLowerCase()))
        return res.status(403).json({error:"Administrator registration requires approval from the site operator."});
      if (input.workspaceSlug === "axiom-preview")
        return res.status(409).json({ error: "That workspace ID is reserved." });
      const passwordHash = await hashPassword(input.password);
      const now = new Date().toISOString();
      try {
        const token = db.transaction(() => {
          const workspace = db.prepare("INSERT INTO workspaces(name,slug,created_at) VALUES(?,?,?)")
            .run(input.workspaceName, input.workspaceSlug, now);
          const account = db.prepare("INSERT INTO users(workspace_id,email,display_name,password_hash,role,created_at) VALUES(?,?,?,?,?,?)")
            .run(workspace.lastInsertRowid, input.email.toLowerCase(), input.displayName, passwordHash, signupRole, now);
          return startVerification(Number(account.lastInsertRowid));
        }).immediate();
        return deliver(res, {
          email: input.email.toLowerCase(), workspaceSlug: input.workspaceSlug, role: signupRole,
        }, token, input.portal);
      } catch (error) {
        if (
          error instanceof Error &&
          /UNIQUE constraint failed/.test(error.message)
        )
          return res.status(409).json({
            error: "That workspace ID is already in use. If you registered earlier, sign in to request a new link.",
          });
        return res.status(500).json({ error: "Account creation failed." });
      }
    },
  );

  app.get(`${base}/session`, (req: AuthRequest, res: Response) => {
    const token = cookieValue(req);
    const principal = token ? findSession(db, token) : undefined;
    if (!principal)
      return res.status(401).json({ error: "Authentication required." });
    const row = db
      .prepare("SELECT expires_at AS expiresAt FROM sessions WHERE id=?")
      .get(principal.sessionId) as { expiresAt: number } | undefined;
    if (!row)
      return res.status(401).json({ error: "Authentication required." });
    return res.json({
      user: {
        id: principal.userId,
        workspaceId: principal.workspaceId,
        workspaceSlug: principal.workspaceSlug,
        email: principal.email,
        role: principal.role,
      },
      csrfToken: principal.csrfHash,
      expiresAt: row.expiresAt,
    });
  });

  app.post(
    `${base}/invitations`,
    requireAuth(db),
    requireRole("owner", "admin"),
    async (req: AuthRequest, res: Response) => {
      const parsed = invitationSchema.safeParse(req.body);
      if (!parsed.success)
        return res
          .status(400)
          .json({
            error:
              "Provide a valid email and invitation role (admin or member).",
          });
      if (parsed.data.role === "admin" && req.auth!.role !== "owner")
        return res.status(403).json({ error: "Only the owner can invite administrators." });
      const email = parsed.data.email.toLowerCase();
      const workspaceId = req.auth!.workspaceId;
      const existingUser = db
        .prepare("SELECT 1 FROM users WHERE workspace_id=? AND email=? AND disabled_at IS NULL")
        .get(workspaceId, email);
      if (existingUser)
        return res
          .status(409)
          .json({ error: "That email already belongs to a workspace user." });
      if (req.auth!.role !== "owner" && db.prepare(
        "SELECT 1 FROM invitations WHERE workspace_id=? AND email=? AND role='admin' AND accepted_at IS NULL AND expires_at>?",
      ).get(workspaceId, email, Math.floor(Date.now() / 1000)))
        return res.status(403).json({ error: "Only the owner can replace an admin invitation." });
      if (parsed.data.sendEmail && (mailer.mode !== "smtp" || req.auth!.workspaceSlug === "axiom-preview"))
        return res.status(400).json({ error: "Email sending is unavailable. Create a link instead." });
      const rawToken = randomBytes(32).toString("base64url");
      const expiresAt = Math.floor(Date.now() / 1000) + 72 * 60 * 60;
      try {
        // Invalidate an older pending link for this same workspace identity.
        const create = db.transaction(() => {
          db.prepare(
            "DELETE FROM invitations WHERE workspace_id=? AND email=? AND accepted_at IS NULL",
          ).run(workspaceId, email);
          db.prepare(
            `INSERT INTO invitations(id,workspace_id,email,role,token_hash,expires_at,created_by,created_at)
          VALUES(?,?,?,?,?,?,?,?)`,
          ).run(
            randomBytes(18).toString("base64url"),
            workspaceId,
            email,
            parsed.data.role,
            digest(rawToken),
            expiresAt,
            req.auth!.userId,
            new Date().toISOString(),
          );
        });
        create.immediate();
        db.prepare("INSERT INTO workspace_admin_events(workspace_id,actor_user_id,action,target,created_at) VALUES(?,?,?,?,?)")
          .run(workspaceId, req.auth!.userId, "invitation_created", email, new Date().toISOString());
        const message = {
          email, workspaceSlug: req.auth!.workspaceSlug, token: rawToken, invitation: true,
          portal: parsed.data.role === "admin" ? "admin" as const : "user" as const,
        };
        const { html, link } = renderMail(mailer.origin, message);
        let delivery = "link";
        if (mailer.mode === "preview" || parsed.data.sendEmail) {
          try {
            await mailer.send(message);
            delivery = mailer.mode;
          } catch {
            delivery = "failed";
          }
        }
        return res.set("Cache-Control", "no-store")
          .status(201)
          .json({
            delivery, html, link,
            invitation: {
              email,
              role: parsed.data.role,
              token: rawToken,
              expiresAt,
            },
          });
      } catch {
        return res
          .status(409)
          .json({ error: "Unable to create an invitation for that email." });
      }
    },
  );

  app.get(
    `${base}/members`,
    requireAuth(db),
    requireRole("owner", "admin"),
    (req: AuthRequest, res: Response) => {
      const members = db
        .prepare(
          `SELECT id,email,display_name AS displayName,role,created_at AS createdAt,
             blocked_at AS blockedAt,
             (SELECT COUNT(*) FROM sessions WHERE user_id=users.id AND expires_at>unixepoch()) AS sessions,
             EXISTS(SELECT 1 FROM email_verifications WHERE user_id=users.id AND verified_at IS NULL) AS pendingVerification
           FROM users WHERE workspace_id=? AND disabled_at IS NULL ORDER BY created_at ASC`,
        )
        .all(req.auth!.workspaceId);
      const invitations = db
        .prepare(
          `SELECT id,email,role,expires_at AS expiresAt,created_at AS createdAt
           FROM invitations WHERE workspace_id=? AND accepted_at IS NULL AND expires_at>?
           ORDER BY created_at DESC`,
        )
        .all(req.auth!.workspaceId, Math.floor(Date.now() / 1000));
      const events = db
        .prepare(
          `SELECT id,action,target,created_at AS createdAt FROM workspace_admin_events
           WHERE workspace_id=? ORDER BY id DESC LIMIT 20`,
        )
        .all(req.auth!.workspaceId);
      const logins=db.prepare("SELECT id,action,target,created_at AS createdAt FROM workspace_admin_events WHERE workspace_id=? AND action LIKE 'login_%' ORDER BY id DESC LIMIT 100").all(req.auth!.workspaceId);
      return res.json({ members, invitations, events, logins, canEmail: mailer.mode === "smtp" && req.auth!.workspaceSlug !== "axiom-preview" });
    },
  );

  app.post(base+"/members/:id/access",requireAuth(db),requireRole("owner","admin"),(req:AuthRequest,res)=>{
    const a=req.auth!, id=Number(req.params.id);
    const parsed=z.enum(["block","unblock","logout"]).safeParse(req.body?.action);
    if(!parsed.success || !Number.isSafeInteger(id)) return res.sendStatus(400);
    const action=parsed.data;
    const member=db.prepare("SELECT email FROM users WHERE id=? AND workspace_id=? AND role='member' AND disabled_at IS NULL AND password_hash!='!preview'").get(id,a.workspaceId) as {email:string}|undefined;
    if(!member || id===a.userId) return res.sendStatus(404);
    db.transaction(()=>{
      const now=new Date().toISOString();
      if(action!=="logout") db.prepare("UPDATE users SET blocked_at=? WHERE id=?").run(action==="block"?now:null,id);
      if(action!=="unblock") db.prepare("DELETE FROM sessions WHERE user_id=?").run(id);
      db.prepare("INSERT INTO workspace_admin_events(workspace_id,actor_user_id,action,target,created_at) VALUES(?,?,?,?,?)").run(a.workspaceId,a.userId,"member_"+action,member.email,now);
    }).immediate();
    return res.sendStatus(204);
  });

  app.delete(
    `${base}/members/:id`,
    requireAuth(db),
    requireRole("owner", "admin"),
    (req: AuthRequest, res: Response) => {
      const memberId = Number(req.params.id);
      if (!Number.isSafeInteger(memberId) || memberId <= 0)
        return res.status(400).json({ error: "Choose a valid member." });
      if (memberId === req.auth!.userId)
        return res.status(409).json({ error: "You cannot remove your own account here." });
      const member = db
        .prepare("SELECT id,role,email FROM users WHERE id=? AND workspace_id=? AND disabled_at IS NULL")
        .get(memberId, req.auth!.workspaceId) as
        | { id: number; role: WorkspaceRole; email: string }
        | undefined;
      if (!member) return res.sendStatus(404);
      if (req.auth!.workspaceSlug === "axiom-preview" && member.email === "member@example.test")
        return res.status(409).json({ error: "The preview member is reserved." });
      if (member.role !== "member" && req.auth!.role !== "owner")
        return res.status(403).json({ error: "Only the owner can remove administrators." });
      if (member.role === "owner") {
        const ownerCount = db
          .prepare("SELECT COUNT(*) AS count FROM users WHERE workspace_id=? AND role='owner' AND disabled_at IS NULL")
          .get(req.auth!.workspaceId) as { count: number };
        if (ownerCount.count <= 1)
          return res.status(409).json({ error: "A workspace must keep at least one owner." });
      }
      const disable = db.transaction(() => {
        db.prepare("DELETE FROM sessions WHERE user_id=?").run(memberId);
        db.prepare("UPDATE email_verifications SET token_hash=NULL WHERE user_id=?").run(memberId);
        db.prepare("UPDATE users SET disabled_at=? WHERE id=? AND workspace_id=?").run(
          new Date().toISOString(), memberId, req.auth!.workspaceId,
        );
        db.prepare("INSERT INTO workspace_admin_events(workspace_id,actor_user_id,action,target,created_at) VALUES(?,?,?,?,?)")
          .run(req.auth!.workspaceId, req.auth!.userId, "member_removed", String(member.email || memberId), new Date().toISOString());
      });
      disable.immediate();
      return res.sendStatus(204);
    },
  );

  app.delete(
    `${base}/invitations/:id`,
    requireAuth(db),
    requireRole("owner", "admin"),
    (req: AuthRequest, res: Response) => {
      const result = db
        .prepare("DELETE FROM invitations WHERE id=? AND workspace_id=? AND accepted_at IS NULL AND (role='member' OR ?='owner')")
        .run(req.params.id, req.auth!.workspaceId, req.auth!.role);
      if (result.changes)
        db.prepare("INSERT INTO workspace_admin_events(workspace_id,actor_user_id,action,target,created_at) VALUES(?,?,?,?,?)")
          .run(req.auth!.workspaceId, req.auth!.userId, "invitation_revoked", req.params.id, new Date().toISOString());
      return result.changes ? res.sendStatus(204) : res.sendStatus(404);
    },
  );

  app.post(
    `${base}/invitations/accept`,
    loginLimiter,
    async (req: Request, res: Response) => {
      const parsed = invitationAcceptSchema.safeParse(req.body);
      if (!parsed.success)
        return res
          .status(400)
          .json({
            error:
              "Provide a valid invitation token, display name, and strong password.",
          });
      const passwordHash = await hashPassword(parsed.data.password);
      const now = Math.floor(Date.now() / 1000);
      try {
        const accept = db.transaction(() => {
          const invite = db
            .prepare(
              `SELECT id,workspace_id AS workspaceId,email,role FROM invitations
          WHERE token_hash=? AND accepted_at IS NULL AND expires_at>?`,
            )
            .get(digest(parsed.data.token), now) as
            | {
                id: string;
                workspaceId: number;
                email: string;
                role: "admin" | "member";
              }
            | undefined;
          if (!invite) return undefined;
          const result = db
            .prepare(
              "INSERT INTO users(workspace_id,email,display_name,password_hash,role,created_at) VALUES(?,?,?,?,?,?) " +
              "ON CONFLICT(workspace_id,email) DO UPDATE SET display_name=excluded.display_name, " +
              "password_hash=excluded.password_hash,role=excluded.role,disabled_at=NULL " +
              "WHERE disabled_at IS NOT NULL RETURNING id",
            )
            .get(
              invite.workspaceId,
              invite.email,
              parsed.data.displayName,
              passwordHash,
              invite.role,
              new Date().toISOString(),
            ) as { id: number } | undefined;
          if (!result) throw new Error("Account already active.");
          db.prepare("INSERT INTO workspace_admin_events(workspace_id,actor_user_id,action,target,created_at) VALUES(?,?,?,?,?)")
            .run(invite.workspaceId, result.id, "invitation_accepted", invite.email, new Date().toISOString());
          const consumed = db
            .prepare(
              "UPDATE invitations SET accepted_at=? WHERE id=? AND accepted_at IS NULL",
            )
            .run(new Date().toISOString(), invite.id);
          if (consumed.changes !== 1)
            throw new Error("Invitation was already consumed.");
          const workspace = db.prepare("SELECT slug FROM workspaces WHERE id=?").get(invite.workspaceId) as { slug: string };
          return {
            token: startVerification(result.id),
            user: { id: result.id, workspaceId: invite.workspaceId, workspaceSlug: workspace.slug, email: invite.email, role: invite.role },
          };
        });
        const accepted = accept.immediate();
        if (!accepted)
          return res
            .status(410)
            .json({
              error: "Invitation is invalid, expired, or already used.",
            });
        return deliver(res, accepted.user, accepted.token, accepted.user.role === "admin" ? "admin" : "user");
      } catch (error) {
        if (
          error instanceof Error &&
          /UNIQUE constraint failed/.test(error.message)
        )
          return res
            .status(409)
            .json({
              error:
                "This invited email already has an account in the workspace.",
            });
        return res
          .status(410)
          .json({ error: "Invitation is invalid, expired, or already used." });
      }
    },
  );

  app.post(`${base}/logout`, (req: Request, res: Response) => {
    const token = cookieValue(req);
    const row = token
      ? (db
          .prepare("SELECT id,csrf AS csrfHash FROM sessions WHERE hash=?")
          .get(digest(token)) as { id: string; csrfHash: string } | undefined)
      : undefined;
    const csrf = req.get("x-csrf-token") ?? "";
    if (row && !equalHex(csrf, row.csrfHash))
      return res.status(403).json({ error: "A valid CSRF token is required." });
    if (row) db.prepare("DELETE FROM sessions WHERE id=?").run(row.id);
    clearSessionCookie(res, secure);
    return res.sendStatus(204);
  });
}

/** Small in-process limiter primitive. Supply a shared/distributed limiter in clustered production deployments. */
export function createLoginRateLimiter(
  options: { windowMs?: number; maxAttempts?: number } = {},
): LoginRateLimiter {
  const windowMs = options.windowMs ?? 15 * 60 * 1000;
  const maxAttempts = options.maxAttempts ?? 10;
  if (
    !Number.isInteger(windowMs) ||
    windowMs < 1000 ||
    !Number.isInteger(maxAttempts) ||
    maxAttempts < 1
  )
    throw new Error("Invalid rate limiter configuration.");
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const clear = (key: string) => {
    buckets.delete(key);
  };
  const middleware: RequestHandler = (req, res, next) => {
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > maxAttempts) {
      res.set(
        "Retry-After",
        String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))),
      );
      return res
        .status(429)
        .json({ error: "Too many authentication attempts. Try again later." });
    }
    // Opportunistic bounded cleanup prevents unbounded stale keys in a long-running process.
    if (buckets.size > 10_000)
      for (const [candidate, item] of buckets)
        if (item.resetAt <= now) buckets.delete(candidate);
    next();
  };
  return { middleware, clear };
}
