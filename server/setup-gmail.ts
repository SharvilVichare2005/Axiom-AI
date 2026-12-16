import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { encryptText } from "./crypto.js";
import { createVerificationMailer, gmailConfig } from "./verification-mail.js";

async function connect(dir: string, email: string, password: string) {
    console.log("Checking Gmail SMTP over TLS...");
    const sender = createVerificationMailer(dir, { ...process.env, ...gmailConfig(email, password) });
    if (!await sender.verify()) throw Error("Sender unavailable");
    const encrypted = await encryptText(JSON.stringify({ email, password }));
    const file = path.join(dir, "gmail.enc");
    const tmp = file + "." + process.pid;
    await writeFile(tmp, encrypted, { flag: "wx", mode: 0o600 });
    await rename(tmp, file);
    console.log("Gmail connected. Refresh the private admin portal or request a new verification link.");
    if (["127.0.0.1", "localhost"].includes(sender.origin.hostname))
      console.log("Local links work on this PC only. For remote recipients, configure APP_URL and host Axiom over HTTPS.");
}

async function form() {
  const dir = path.resolve(process.env.DATA_DIR || "./data");
  if (createVerificationMailer(dir).mode !== "preview") throw Error("SMTP configured");
  let raw = "";
  for await (const part of process.stdin) raw += part;
  const { email, password } = z.object({
    email: z.string().email(), password: z.string().length(16),
  }).parse(JSON.parse(raw));
  await connect(dir, email, password);
}

async function setup() {
  if (!process.stdin.isTTY) throw Error("An interactive terminal is required.");
  const dir = path.resolve(process.env.DATA_DIR || "./data");
  if (createVerificationMailer(dir).mode !== "preview") {
    console.log("SMTP is already configured through environment settings. Those settings take priority.");
    return;
  }
  let hidden = false;
  const output = new Writable({ write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  } });
  const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  try {
    console.log("Axiom AI  |  Connect a Gmail sender\n");
    console.log("Enable 2-Step Verification and create an app password named Axiom AI.");
    console.log("https://myaccount.google.com/apppasswords\n");
    console.log("This checks the login with Gmail and saves it encrypted on this computer.");
    console.log("New accounts will receive verification emails. Invitations use this sender too.");
    console.log("No test email will be sent. Press Ctrl+C to cancel.\n");
    const email = (await rl.question("Sender Gmail address > ")).trim().toLowerCase();
    if (!z.string().email().safeParse(email).success) {
      console.log("Enter a valid Gmail or Google Workspace address.");
      return;
    }
    process.stdout.write("16-character app password (input hidden, never your regular password) > ");
    hidden = true;
    const password = (await rl.question("")).replace(/\s/g, "");
    hidden = false;
    console.log();
    if (password.length !== 16) {
      console.log("Expected a 16-character Google app password. Settings unchanged.");
      return;
    }
    await connect(dir, email, password);
  } finally {
    rl.close();
    process.stdin.pause();
    process.stdin.unref();
  }
}
(process.argv.includes("--form") ? form() : setup()).catch((error) => {
  console.error(error?.code === "EAUTH"
    ? "Google rejected the login. Check your sender address and generate a new app password."
    : "Setup failed. Check the connection to smtp.gmail.com on port 465 and access to the project data folder.");
  process.exitCode = 1;
});
