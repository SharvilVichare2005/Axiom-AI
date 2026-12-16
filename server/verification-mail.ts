import type { ClientMail } from "../shared/client-mail.js";
import { watchFile } from "node:fs";
import { readFile } from "node:fs/promises";
import { decryptText } from "./crypto.js";
import nodemailer from "nodemailer";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

export type VerificationMessage = {
  email: string;
  workspaceSlug: string;
  portal: "admin" | "user";
  token: string;
  invitation?: boolean;
};
export type VerificationMailer = {
  mode: "smtp" | "preview";
  origin: URL;
  send: (message: VerificationMessage) => Promise<void>;
};

export const verificationMinutes = 30;

export function renderMail(origin: URL, { workspaceSlug, portal, token, invitation }: VerificationMessage) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(workspaceSlug)) throw Error("Invalid workspace ID.");
  // Both the origin and URL path come from trusted configuration.
  const url = new URL(portal === "admin" ? "/admin" : "/", origin);
  url.hash = new URLSearchParams(invitation ? { invite: token, workspace: workspaceSlug } : { verify: token }).toString();
  const href = url.href.replaceAll("&", "&amp;");
  const heading = invitation ? "Join your workspace" : "Verify your email";
  const action = invitation ? "Accept invitation" : "Verify email and sign in";
  const label = portal === "admin" ? "admin" : "user";
  const intro = invitation ? "You have been invited to join this Axiom workspace as " + (portal === "admin" ? "an administrator." : "a member.") + " Set up your password, then verify your email." : "This private link verifies your email and signs you in to the Axiom " + label + " portal. Do not forward it.";
  const help = invitation ? "This invitation expires in 72 hours. If you do not recognize this workspace, ignore this message." : "The link expires in " + verificationMinutes + " minutes. If you did not request this account, ignore this message.";
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<body style="background:#f3f6f2;font:16px/1.55 Arial,sans-serif;color:#133b30;padding:24px">
<div style="max-width:480px;margin:auto;background:white;border-radius:16px;overflow:hidden">
<div style="background:#103f33;color:#f7d89e;padding:22px 32px;font:26px Georgia,serif">Axiom AI</div>
<div style="padding:14px 32px 30px"><h1 style="font:30px Georgia,serif">${heading}</h1>
<p>${intro}</p><p>Workspace ID &nbsp; <strong>${workspaceSlug}</strong></p>
<p style="margin:28px 0"><a href="${href}" style="display:inline-block;background:#103f33;color:white;text-decoration:none;border-radius:9px;padding:13px 22px">${action}</a></p>
<p style="font-size:14px;color:#496059">${help}</p>
<p style="font-size:12px;word-break:break-all">Or open this link in your browser<br>${href}</p></div></div></body></html>`;
  const subject = invitation ? "Join your Axiom AI workspace" : "Verify your Axiom AI email";
  const text = [intro, "Workspace ID: " + workspaceSlug, action + ": " + url.href, help].join("\n\n");
  return { subject, html, text, link: url.href };
}

export function renderReportMail(draft:ClientMail, sender:string) {
  const escape = (s:string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
  const note = "The attached PDF includes the summary, full analysis and quoted source passages. Check the original documents before acting.";
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<body style="background:#f3f6f2;font:16px/1.55 Arial,sans-serif;color:#133b30;padding:24px">
<div style="max-width:480px;margin:auto;background:white;border-radius:16px;overflow:hidden">
<div style="background:#103f33;color:#f7d89e;padding:22px 32px;font:26px Georgia,serif">Axiom AI</div>
<div style="padding:14px 32px 30px"><h1 style="font:30px Georgia,serif">Your contract review</h1>
<p>Shared by <strong>${escape(sender)}</strong></p>
<p>${escape(draft.message).replace(/\r?\n/g,"<br>")}</p>
<p style="font-size:14px;color:#496059">${note}</p></div></div></body></html>`;
  return {subject:draft.subject,html,text:["Axiom AI", "Shared by "+sender,draft.message,note].join("\n\n")};
}

export function gmailConfig(email: string, password: string) {
  return { SMTP_HOST: "smtp.gmail.com", SMTP_PORT: "465", SMTP_FROM: email, SMTP_USER: email, SMTP_PASS: password };
}

// The local setup program saves only a verified Gmail login. Production uses deployment secrets.
export async function loadMailer(dataDir: string) {
  const active = createVerificationMailer(dataDir);
  if (active.mode === "smtp" || process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== undefined) return active;
  const file = path.join(dataDir, "gmail.enc");
  async function refresh() {
    try {
      const config = z.object({ email: z.string().email(), password: z.string().length(16) })
        .parse(JSON.parse(await decryptText(await readFile(file, "utf8"))));
      Object.assign(active, createVerificationMailer(dataDir, { ...process.env, ...gmailConfig(config.email, config.password) }));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") console.warn("Could not load Gmail settings. Run Setup Gmail.cmd again.");
      Object.assign(active, createVerificationMailer(dataDir));
    }
  }
  await refresh();
  watchFile(file, { interval: 1000, persistent: false }, () => void refresh());
  return active;
}

export function createVerificationMailer(dataDir: string, env = process.env): VerificationMailer & { verify: () => Promise<boolean>; sendReport:(draft:ClientMail,sender:string,pdf:Buffer,filename:string)=>Promise<void> } {
  const production = env.NODE_ENV === "production";
  if (production && !env.APP_URL) throw Error("Set APP_URL to the public HTTPS origin for verification links.");
  const origin = new URL(env.APP_URL || "http://127.0.0.1:5173");
  if (origin.href !== origin.origin + "/" ||
      !(origin.protocol === "https:" || (!production && origin.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(origin.hostname)))) {
    throw Error("APP_URL must be an HTTPS origin or a local development URL.");
  }
  const preview = !production && !env.SMTP_HOST && !env.SMTP_USER && !env.SMTP_PASS && !env.SMTP_FROM;
  const port = Number(env.SMTP_PORT || 587);
  if (!preview && (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS ||
    !z.string().email().safeParse(env.SMTP_FROM).success ||
    !Number.isInteger(port) || port <= 0 || port > 65535)) {
    throw Error("Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM for verification.");
  }
  const transport = preview ? null : nodemailer.createTransport({
    host: env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    disableFileAccess: true, disableUrlAccess: true,
  });

  return {
    origin,
    verify: async () => transport ? transport.verify() : false,
    mode: preview ? "preview" : "smtp",
    async sendReport(draft,sender,pdf,filename) {
      if (!transport) throw Error("No sender");
      const result = await transport.sendMail({
        from:{name:"Axiom AI",address:env.SMTP_FROM!},to:{name:"",address:draft.to},
        replyTo:{name:"",address:sender},
        ...renderReportMail(draft,sender),
        attachments:[{filename,content:pdf,contentType:"application/pdf"}],
      });
      if(!result.accepted.length) throw Error("Recipient rejected");
    },
    async send(message) {
      const { email, workspaceSlug, invitation } = message;
      const { html, text, subject } = renderMail(origin, message);
      if (!transport || workspaceSlug === "axiom-preview") {
        const dir = path.join(dataDir, "mail-preview");
        await mkdir(dir, { recursive: true, mode: 0o700 });
        // No address or credentials in file names. Never serve previews over HTTP.
        const key = createHash("sha256").update(email).digest("hex").slice(0, 12);
        await writeFile(path.join(dir, workspaceSlug + "-" + key + (invitation ? "-invite.html" : ".html")), html, { mode: 0o600 });
        return;
      }
      const result = await transport.sendMail({
        from: { name: "Axiom AI", address: env.SMTP_FROM! },
        to: { name: "", address: email },
        subject, text,
        html,
      });
      if (!result.accepted.length) throw Error("SMTP recipient rejected.");
    },
  };
}
