import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { VerificationMessage } from "./verification-mail.js";
import Database from "better-sqlite3";
import {
  bootstrapOwner,
  initializeAuthSchema,
  mountAuthRoutes,
  requireAuth,
  requireRole,
  type AuthRequest,
} from "./auth.js";

test("auth sessions, stable CSRF, role checks, and single-use workspace invitations", async (t) => {
  const db = new Database(":memory:");
  initializeAuthSchema(db);
  assert.equal(
    await bootstrapOwner(db, {
      workspaceName: "Test Workspace",
      workspaceSlug: "test-workspace",
      displayName: "Workspace Owner",
      email: "owner@example.test",
      password: "OwnerPassword123!",
    }),
    true,
  );
  assert.equal(
    await bootstrapOwner(db, {
      workspaceName: "Other",
      workspaceSlug: "other-workspace",
      displayName: "Other",
      email: "other@example.test",
      password: "OtherPassword123!",
    }),
    false,
  );

  const app = express();
  app.use(express.json());
  const mail: VerificationMessage[] = [];
  const invites: VerificationMessage[] = [];
  let failDelivery = false;
  mountAuthRoutes(app, db, {
    mailer: { origin: new URL("https://example.test"), mode: "smtp", async send(message) {
      if (failDelivery) throw Error("Simulated outage");
      (message.invitation ? invites : mail).push(message);
    } },
    bootstrapSecret: "test-bootstrap-secret",
    secureCookies: false,
    allowDemoSession: true,
  });
  app.get("/test/owner", requireAuth(db), requireRole("owner"), (req, res) =>
    res.json({ userId: (req as AuthRequest).auth?.userId }),
  );
  app.get(
    "/test/admin",
    requireAuth(db),
    requireRole("owner", "admin"),
    (_req, res) => res.sendStatus(204),
  );
  app.get("/test/member", requireAuth(db), requireRole("member"), (_req, res) =>
    res.sendStatus(204),
  );

  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  t.after(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    db.close();
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  const request = (path: string, init: RequestInit = {}) =>
    fetch(base + path, init);
  const json = (body: unknown, headers: Record<string, string> = {}) => ({
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

  // A development server with a real workspace must never preview its owner.
  const preview = await request("/api/auth/demo", json({ portal: "admin" }));
  assert.equal(preview.status, 404);
  assert.equal(preview.headers.get("set-cookie"), null);

  for (const portal of ["user", undefined]) {
    const wrong = await request("/api/auth/login", json({ portal, workspaceSlug: "test-workspace", email: "owner@example.test", password: "OwnerPassword123!" }));
    assert.equal(wrong.status, 403);
    assert.equal((await wrong.json()).requiredPortal, "admin");
    assert.equal(wrong.headers.get("set-cookie"), null);
  }
  const login = await request(
    "/api/auth/login",
    json({
      workspaceSlug: "test-workspace",
      email: "OWNER@example.test", portal: "admin",
      password: "OwnerPassword123!",
    }),
  );
  assert.equal(login.status, 200);
  const loginBody = (await login.json()) as {
    csrfToken: string;
    user: { role: string; workspaceId:number };
  };
  assert.equal(loginBody.user.role, "owner");
  const cookie = login.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie?.startsWith("axiom_session="));

  const sessionHeaders = { cookie: cookie! };
  const session1 = await request("/api/auth/session", {
    headers: sessionHeaders,
  });
  const session2 = await request("/api/auth/session", {
    headers: sessionHeaders,
  });
  assert.equal(session1.status, 200);
  assert.equal(session2.status, 200);
  const sessionBody1 = (await session1.json()) as { csrfToken: string };
  const sessionBody2 = (await session2.json()) as { csrfToken: string };
  assert.equal(sessionBody1.csrfToken, loginBody.csrfToken);
  assert.equal(
    sessionBody2.csrfToken,
    loginBody.csrfToken,
    "another open tab must retain the same CSRF token",
  );

  const noCsrf = await request("/test/owner", { headers: sessionHeaders });
  assert.equal(noCsrf.status, 403);
  const ownerAccess = await request("/test/owner", {
    headers: { ...sessionHeaders, "x-csrf-token": loginBody.csrfToken },
  });
  assert.equal(ownerAccess.status, 200);
  const wrongRole = await request("/test/member", {
    headers: { ...sessionHeaders, "x-csrf-token": loginBody.csrfToken },
  });
  assert.equal(wrongRole.status, 403);

  const issued = await request(
    "/api/auth/invitations",
    json(
      { email: "member@example.test", role: "member" },
      {
        ...sessionHeaders,
        "x-csrf-token": loginBody.csrfToken,
      },
    ),
  );
  assert.equal(issued.status, 201);
  const issuedBody = (await issued.json()) as {
    html: string; link: string; delivery: string;
    invitation: { token: string; expiresAt: number; role: string };
  };
  assert.equal(issuedBody.invitation.role, "member");
  assert.equal(issuedBody.delivery, "link");
  assert.equal(invites.length, 0);
  assert.ok(issuedBody.html.includes("Accept invitation"));
  assert.ok(issuedBody.link.includes("#invite=" + issuedBody.invitation.token));
  assert.ok(
    issuedBody.invitation.expiresAt >
      Math.floor(Date.now() / 1000) + 71 * 60 * 60,
  );
  assert.ok(
    db
      .prepare("SELECT 1 FROM invitations WHERE token_hash=?")
      .get(
        (await import("node:crypto"))
          .createHash("sha256")
          .update(issuedBody.invitation.token)
          .digest("hex"),
      ),
  );
  assert.equal(
    db
      .prepare("SELECT 1 FROM invitations WHERE token_hash=?")
      .get(issuedBody.invitation.token),
    undefined,
    "the raw invitation token must not be stored",
  );

  const mismatchClaim = await request(
    "/api/auth/invitations/accept",
    json({
      token: issuedBody.invitation.token,
      email: "attacker@example.test",
      displayName: "Member",
      password: "MemberPassword123!",
    }),
  );
  assert.equal(
    mismatchClaim.status,
    400,
    "acceptance does not allow a caller-supplied email claim",
  );
  const accepted = await request(
    "/api/auth/invitations/accept",
    json({
      token: issuedBody.invitation.token,
      displayName: "New Member",
      password: "MemberPassword123!",
    }),
  );
  assert.equal(accepted.status, 202);
  assert.equal(accepted.headers.get("set-cookie"), null);
  const user = (await accepted.json()) as {
    user: { email: string; role: string; workspaceId: number };
  };
  assert.deepEqual(user.user, {
    id: 2,
    email: "member@example.test",
    workspaceSlug: "test-workspace",
    role: "member",
    workspaceId: 1,
  });
  const replay = await request(
    "/api/auth/invitations/accept",
    json({
      token: issuedBody.invitation.token,
      displayName: "Replay",
      password: "ReplayPassword123!",
    }),
  );
  assert.equal(replay.status, 410);

  const post = (route: string, body: unknown) => request("/api/auth/" + route, json(body));
  const verify = (token: string) => post("verify-email", { token });
  async function verifySession(token: string, role: string) {
    const result = await verify(token);
    assert.equal(result.status, 200);
    const cookie = result.headers.get("set-cookie")!;
    assert.match(cookie, /HttpOnly/);
    const session = await result.json();
    assert.equal(session.user.role, role);
    const headers = { cookie: cookie.split(";")[0], "x-csrf-token": session.csrfToken };
    const restored = await request("/api/auth/session", { headers });
    assert.equal(restored.status, 200);
    assert.equal((await restored.json()).user.id, session.user.id);
    assert.equal((await request("/test/admin", { headers })).status, role === "member" ? 403 : 204);
    const replay = await verify(token);
    assert.equal(replay.status, 410);
    assert.equal(replay.headers.get("set-cookie"), null);
  }
  const memberCredentials = { workspaceSlug: "test-workspace", email: "member@example.test", password: "MemberPassword123!" };
  assert.equal(mail[0].email, memberCredentials.email);
  assert.equal(mail[0].portal, "user");
  assert.equal((await post("login", memberCredentials)).status, 403);
  await verifySession(mail[0].token, "member");

  const adminInvite = await request("/api/auth/invitations", json(
    { email: "admin@example.test", role: "admin", sendEmail: true }, { ...sessionHeaders, "x-csrf-token": loginBody.csrfToken }
  ));
  const admin = { ...memberCredentials, email: "admin@example.test", portal: "admin" };
  assert.equal(invites.length, 1);
  assert.equal(invites[0].portal, "admin");
  assert.equal(invites[0].email, admin.email);
  const acceptedAdmin = await post("invitations/accept", {
    token: (await adminInvite.json()).invitation.token, displayName: "Admin", password: admin.password,
  });
  assert.equal(acceptedAdmin.status, 202);
  assert.equal(mail[1].portal, "admin");
  assert.equal(mail[1].email, admin.email);
  for (const portal of ["user", "admin"]) {
    assert.equal((await post("login", { ...admin, portal })).status, 403);
  }
  await verifySession(mail[1].token, "admin");
  const wrongAdmin = await post("login", { ...admin, portal: "user" });
  assert.equal(wrongAdmin.status, 403);
  assert.equal(wrongAdmin.headers.get("set-cookie"), null);
  assert.equal((await post("login", admin)).status, 200);

  for (const portal of ["user", "admin"]) {
    const login = { ...memberCredentials, portal, workspaceSlug: "new-" + portal };
    const role = portal === "admin" ? "admin" : "member";
    failDelivery = portal === "admin";
    const result = await post("register", { ...login, portal, workspaceName: "New", displayName: "Test" });
    assert.equal(result.status, failDelivery ? 503 : 202);
    assert.equal(result.headers.get("set-cookie"), null);
    const response = await result.json();
    assert.ok(response.verificationRequired);
    assert.equal(response.portal, portal);
    assert.equal(response.user.role, role);
    assert.equal(response.csrfToken, undefined);
    assert.equal(response.token, undefined);
    const unverified = await post("login", login);
    assert.equal(unverified.status, 403);
    assert.equal(unverified.headers.get("set-cookie"), null);
    if (failDelivery) {
      failDelivery = false;
      assert.equal((await post("resend-verification", login)).status, 202);
    }
    const first = mail.at(-1)!;
    assert.equal(first.portal, portal);
    assert.equal(first.workspaceSlug, login.workspaceSlug);
    assert.equal((await post("resend-verification", login)).status, 429);
    assert.equal((await post("resend-verification", { ...login, password: "wrong" })).status, 401);
    assert.equal(db.prepare("SELECT 1 FROM email_verifications WHERE token_hash=?").get(first.token), undefined);
    db.prepare("UPDATE email_verifications SET sent_at=sent_at-61 WHERE verified_at IS NULL").run();
    assert.equal((await post("resend-verification", login)).status, 202);
    assert.equal((await verify(first.token)).status, 410);
    db.prepare("UPDATE email_verifications SET sent_at=sent_at-1801 WHERE verified_at IS NULL").run();
    assert.equal((await verify(mail.at(-1)!.token)).status, 410);
    assert.equal((await post("resend-verification", login)).status, 202);
    await verifySession(mail.at(-1)!.token, role);
    const signIn = await post("login", login);
    assert.equal(signIn.status, 200);
    assert.equal((await signIn.json()).user.role, role);
    const other = { ...login, portal: portal === "admin" ? "user" : "admin" };
    const denied = await post("login", other);
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("set-cookie"), null);
    assert.equal((await denied.json()).requiredPortal, portal);
    assert.equal((await post("register", { ...other, workspaceName: "Other", displayName: "Other" })).status, 409);
  }

  const memberLogin = await request(
    "/api/auth/login",
    json({
      workspaceSlug: "test-workspace",
      email: "member@example.test",
      password: "MemberPassword123!",
    }),
  );
  assert.equal(memberLogin.status, 200);
  const memberCookie = memberLogin.headers.get("set-cookie")?.split(";")[0];
  const memberCsrf = ((await memberLogin.json()) as { csrfToken: string })
    .csrfToken;
  const memberAccess = await request("/test/member", {
    headers: { cookie: memberCookie!, "x-csrf-token": memberCsrf },
  });
  assert.equal(memberAccess.status, 204);
  const memberAdminAccess = await request("/test/admin", {
    headers: { cookie: memberCookie!, "x-csrf-token": memberCsrf },
  });
  assert.equal(memberAdminAccess.status, 403);
  const rejected = await request("/api/auth/login", json({
    workspaceSlug: "test-workspace",
    email: "member@example.test",
    password: "MemberPassword123!",
    portal: "admin",
  }));
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.get("set-cookie"), null);
  const memberList = await request("/api/auth/members", {
    headers: { cookie: memberCookie!, "x-csrf-token": memberCsrf },
  });
  assert.equal(memberList.status, 403);

  const target=db.prepare("SELECT id FROM users WHERE email=? AND workspace_id=?").get(memberCredentials.email,loginBody.user.workspaceId) as {id:number};
  const changeAccess=(action:string)=>request("/api/auth/members/"+target.id+"/access",json({action},{...sessionHeaders,"x-csrf-token":loginBody.csrfToken}));
  assert.equal((await changeAccess("logout")).status,204);
  assert.equal((await request("/api/auth/session",{headers:{cookie:memberCookie!}})).status,401);
  assert.equal((await changeAccess("block")).status,204);
  assert.equal((await post("login",memberCredentials)).status,401);
  assert.equal((await changeAccess("unblock")).status,204);
  assert.equal((await post("login",memberCredentials)).status,200);
  const logout = await request("/api/auth/logout", {
    ...json({}, { ...sessionHeaders, "x-csrf-token": loginBody.csrfToken }),
  });
  assert.equal(logout.status, 204);
  const afterLogout = await request("/test/owner", {
    headers: { ...sessionHeaders, "x-csrf-token": loginBody.csrfToken },
  });
  assert.equal(afterLogout.status, 401);
});
test("production restricts admin registration and requires a fresh single-use email link on login",async t=>{
  const db=new Database(":memory:");
  initializeAuthSchema(db);
  const app=express();
  app.use(express.json());
  const messages:VerificationMessage[]=[];
  const user={email:"operator@example.test",workspaceName:"Pilot",workspaceSlug:"pilot",displayName:"Operator",password:"Secure123!Example",portal:"admin"};
  mountAuthRoutes(app,db,{productionAccess:{adminEmails:[user.email]},secureCookies:true,
    mailer:{mode:"smtp",origin:new URL("https://example.test"),async send(m){ messages.push(m); }}});
  const server=app.listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>server.once("listening",resolve));
  t.after(()=>{server.close();db.close();});
  const address=server.address();
  assert.ok(address && typeof address==="object");
  const post=(route:string,body:unknown)=>fetch("http://127.0.0.1:"+address.port+"/api/auth/"+route,{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
  assert.equal((await post("register",{...user,email:"other@example.test"})).status,403);
  assert.equal((await post("register",user)).status,202);
  assert.equal((await post("verify-email",{token:messages[0].token})).status,200);
  const login=await post("login",{portal:user.portal,email:user.email,workspaceSlug:user.workspaceSlug,password:user.password});
  assert.equal(login.status,202);
  assert.equal(login.headers.get("set-cookie"),null);
  const link={token:messages[1].token};
  assert.match((await post("verify-email",link)).headers.get("set-cookie")||"",/Secure/);
  assert.equal((await post("verify-email",link)).status,410);
});
