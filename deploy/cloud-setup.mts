import {decryptText} from "../server/crypto.ts"
import {readFile} from "node:fs/promises"
import pg from "pg"
import {spawnSync} from "node:child_process"
const c=new pg.Client({connectionString:process.env.NHOST_DATABASE_URL,ssl:{rejectUnauthorized:true},connectionTimeoutMillis:9000})
try{
 const {email,password}=JSON.parse(await decryptText(await readFile("data/gmail.enc","utf8")))
 if(!email||password?.length!==16)throw Error()
 await c.connect()
 await c.query(`create table if not exists axiom_private.portal_accounts(
 id serial primary key,email text unique not null,slug text not null,role text not null,pass text not null,
 verified boolean default false,blocked boolean default false,token text,deadline timestamptz,
 session_id text,expires timestamptz,last_login timestamptz);
 create table if not exists axiom_private.portal_limits(k text primary key,n int,until_at timestamptz);
 create table if not exists axiom_private.portal_reports(
 id serial primary key,account_id int not null references axiom_private.portal_accounts(id) on delete cascade,
 title text not null,created timestamptz default now(),pdf bytea not null);
 create index if not exists portal_reports_owner on axiom_private.portal_reports(account_id,id desc);
 create table if not exists axiom_private.admin_invites(email text primary key, digest text unique not null, expires timestamptz not null);
 alter table axiom_private.portal_accounts add column if not exists google_sub text unique;
 create table if not exists axiom_private.portal_docs(id serial primary key,account_id int not null references axiom_private.portal_accounts on delete cascade,name text not null,source text not null,body bytea not null,extracted text not null,created timestamptz default now());
 create index if not exists docs_by_owner on axiom_private.portal_docs(account_id,id);
 create table if not exists axiom_private.portal_chats(account_id int references axiom_private.portal_accounts on delete cascade,id uuid,content jsonb,updated timestamptz default now(),primary key(account_id,id));
 create table if not exists axiom_private.portal_controls(feature text primary key,enabled boolean not null);
 revoke all on axiom_private.portal_controls,axiom_private.portal_docs,axiom_private.portal_chats,axiom_private.admin_invites,axiom_private.portal_reports,axiom_private.portal_accounts,axiom_private.portal_limits from public`)
 console.log("Nhost tables ready")
 if(process.argv.includes("--publish-secrets")){
 const x=spawnSync(process.execPath,["node_modules/wrangler/bin/wrangler.js","secret","bulk"],{input:JSON.stringify({DB:process.env.NHOST_DATABASE_URL,FROM:email,PASS:password}),encoding:"utf8"})
 console.log("Secret provisioning exit",x.status)
 if(x.status!==0)process.exitCode=1
 }
}catch(e){console.error("Setup failed",e.code||e.name);process.exitCode=1}finally{await c.end()}
