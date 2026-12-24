import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {deserialize} from "node:v8";
import Database from "better-sqlite3";
import type {PoolClient} from "pg";
import {initializeAuthSchema} from "./auth.js";
import {installQueue,syncBatch,acknowledge,startHybrid} from "./hybrid.js";
import {decryptBytes} from "./crypto.js";
import {clientMail} from "../shared/client-mail.js";
import {renderReportMail} from "./verification-mail.js";
import {draftReport,suggestRecovery} from "./assistance.js";
import {loadConfig} from "./config.js";

process.env.NODE_ENV="test";
process.env.DATA_ENCRYPTION_KEY=randomBytes(32).toString("hex");
delete process.env.NHOST_DATABASE_URL;

test("encrypted mirror isolates workspaces, skips demo and credentials, preserves new writes across retry and pause",async()=>{
  const db=new Database(":memory:");
  initializeAuthSchema(db);
  db.exec(`
    INSERT INTO workspaces(name,slug,created_at) VALUES('A','a','now'),('B','b','now'),('Preview','axiom-preview','now');
    INSERT INTO users(workspace_id,email,display_name,password_hash,role,created_at) VALUES(1,'test@example.com','One','secret','member','now');
  `);
  const id=installQueue(db);
  const sync=startHybrid(db);
  sync.pause(2,true);
  const calls:{sql:string,args:any[]}[]=[];
  const pg={query:async(sql:string,args:any[])=>{calls.push({sql,args});}} as unknown as PoolClient;
  const first=await syncBatch(db,pg,id);
  assert.equal(first.length,2);
  assert.ok(first.every(r=>r.workspace_id===1));
  const payload=calls.find(c=>c.args[2]==="users")!.args[4];
  assert.equal(payload.includes("test@example.com"),false);
  const decrypted=deserialize(await decryptBytes(payload));
  assert.equal(decrypted.row.email,"test@example.com");
  assert.equal(decrypted.row.password_hash,undefined);
  db.exec("UPDATE users SET display_name='Changed' WHERE id=1");
  acknowledge(db,first);
  assert.equal(sync.state(1).pending,1);
  assert.equal(sync.state(2).pending,1);
  db.exec("DELETE FROM users WHERE id=1");
  const changes=await syncBatch(db,pg,id);
  assert.match(calls.at(-1)!.sql,/DELETE FROM axiom_private/);
  acknowledge(db,changes);
  assert.equal(sync.state(1).pending,0);
  sync.pause(2,false);
  const broken={query:async()=>{throw Error("offline")}} as unknown as PoolClient;
  await assert.rejects(syncBatch(db,broken,id));
  assert.equal(sync.state(2).pending,1);
  assert.equal(installQueue(db),id);
  db.prepare("INSERT INTO process_runs VALUES(?,1,1,'review','running',null,'now','now')").run(randomUUID());
  installQueue(db);
  assert.deepEqual(db.prepare("SELECT status FROM process_runs").get(),{status:"interrupted"});
  sync.stop();db.close();
});

test("client message validates one address, escapes HTML and rejects header injection",()=>{
  const draft={id:randomUUID(),to:"client@example.test",subject:"Review",message:"<img>\nNext step"};
  assert.equal(clientMail.safeParse(draft).success,true);
  assert.equal(clientMail.safeParse({...draft,to:"a@example.org,b@example.org"}).success,false);
  assert.equal(clientMail.safeParse({...draft,subject:"Review\r\nBcc: me@example.org"}).success,false);
  assert.equal(clientMail.safeParse({...draft,replyTo:"fake@example.org"}).success,false);
  assert.match(renderReportMail(draft,"member@example.org").html,/&lt;img&gt;<br>Next step/);
});

test("AI can draft text only and receives no customer information when troubleshooting",async(t)=>{
  const config=loadConfig();
  let result:unknown={subject:"Review",message:"Confirm the deadline.\n\nBest,\n[Your Name]"};
  let request="";
  t.mock.method(globalThis,"fetch",async(_url:string,init:RequestInit)=>{
    request=String(init.body);
    return Response.json({message:{content:JSON.stringify(result)}});
  });
  const draft=await draftReport(config,"fictional case");
  assert.match(draft.message,/PDF attached/);
  assert.doesNotMatch(draft.message,/Your Name/);
  result={...draft,to:"client@example.org"};
  await assert.rejects(draftReport(config,"fictional case"));
  result={advice:"Save your results."};
  await suggestRecovery(config,"review");
  assert.doesNotMatch(request,/fictional case|client@example/);
});

test("Partial payments reduce principal after each payment and preserve leap-year accrual", async () => {
  const {paymentTerms} = await import("./paymentTerms");
  const {paymentSchedule} = await import("../shared/calendarInterest");
  const terms = paymentTerms("Invoice amount INR 120,000. Payment received on 31 January 2024: INR 25,000. Paid INR 20,000 on 10 December 2023. INR 30,000 paid on 31 December 2023. Paid INR 15,000 on 29 February 2024.");
  assert.equal(terms.receiptDate, undefined);
  assert.equal(terms.amount,120000);
  const simulate = (date:string)=>paymentSchedule(120000,12,"yearly","2023-12-15",date,terms.payments);
  const result = simulate("2024-02-29");
  assert.deepEqual(result.rows.map(row=>row.remaining),[100000,70000,45000,30000]);
  assert.deepEqual(result.rows.map(row=>row.days),[0,16,31,29]);
  assert.equal(result.charge,1665.37);
  assert.equal(simulate("2023-12-31").charge,526.03);
  assert.equal(simulate("2024-03-01").charge,1675.21);
});
