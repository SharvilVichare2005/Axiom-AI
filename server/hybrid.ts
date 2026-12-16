import type Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { serialize } from "node:v8";
import { Pool, type PoolClient } from "pg";
import { encryptBytes } from "./crypto.js";

// Explicit projections prevent future password, invite or session fields from entering the mirror.
const fields: Record<string,string> = {
  workspaces:"id,name,slug,created_at",
  users:"id,workspace_id,email,display_name,role,created_at,disabled_at,blocked_at",
  email_verifications:"user_id,verified_at,sent_at",
  invitations:"id,workspace_id,email,role,expires_at,created_by,created_at,accepted_at",
  documents:"id,workspace_id,owner_id,name,mime,size,created_at,extracted_text,encrypted_upload",
  conversations:"id,workspace_id,user_id,title,created_at,updated_at,attached_ids",
  messages:"id,conversation_id,role,content,created_at,evidence",
  matters:"id,workspace_id,created_by,name,client_label,status,created_at",
  review_archive:"id,workspace_id,owner_id,filename,pdf,created_at",
  audit_events:"id,workspace_id,user_id,action,resource_type,resource_id,created_at",
  workspace_admin_events:"id,workspace_id,actor_user_id,action,target,created_at",
  workflow_runs:"id,workspace_id,user_id,workflow_type,document_id,result,created_at",
  ma_reviews:"id,workspace_id,user_id,document_id,perspective,result,sources,created_at",
  ma_redlines:"id,workspace_id,review_id,result,created_at",
  ma_graph_runs:"id,workspace_id,user_id,document_id,perspective,status,state_json,created_at,updated_at",
  legal_playbooks:"workspace_id,rules_json,updated_at",
  feedback:"id,workspace_id,user_id,message,created_at",
  process_runs:"id,workspace_id,user_id,operation,status,stage,created_at,updated_at"
};
type Change={seq:number;workspace_id:number;kind:string;record_id:string};
type Run={id:string;workspace_id:number;user_id:number;operation:string;stage:string;status:string;created_at:string;updated_at:string};
const key=(kind:string)=>kind==="legal_playbooks"?"workspace_id":kind==="email_verifications"?"user_id":"id";
export const cloudSchema=`
  CREATE TABLE IF NOT EXISTS axiom_private.workspace_records(
    installation uuid NOT NULL, workspace_id bigint NOT NULL, kind text NOT NULL, record_id text NOT NULL,
    ciphertext bytea NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(installation,workspace_id,kind,record_id));
  CREATE TABLE IF NOT EXISTS axiom_private.process_runs(
    id text PRIMARY KEY, workspace_id bigint, user_id bigint, operation text, status text,
    stage text, created_at text, updated_at text);
  REVOKE ALL ON axiom_private.workspace_records, axiom_private.process_runs FROM PUBLIC;
`;

export function installQueue(db:Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sync_identity(id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS sync_state(workspace_id INTEGER PRIMARY KEY,paused INTEGER DEFAULT 0,last_sync TEXT);
    CREATE TABLE IF NOT EXISTS sync_queue(seq INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id INTEGER NOT NULL,
      kind TEXT NOT NULL, record_id TEXT NOT NULL, UNIQUE(workspace_id,kind,record_id));
    CREATE TABLE IF NOT EXISTS process_runs(id TEXT PRIMARY KEY, workspace_id INTEGER NOT NULL,user_id INTEGER NOT NULL,
      operation TEXT NOT NULL,status TEXT NOT NULL,stage TEXT,created_at TEXT,updated_at TEXT);
    CREATE INDEX IF NOT EXISTS run_history ON process_runs(workspace_id,updated_at DESC);
  `);
  db.transaction(()=>{
    db.prepare("INSERT INTO sync_identity SELECT ? WHERE NOT EXISTS (SELECT 1 FROM sync_identity)").run(randomUUID());
    for(const kind of Object.keys(fields)){
      if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(kind)) continue;
      const id=key(kind);
      const ws=(r:string)=>kind==="workspaces"?r+".id":kind==="email_verifications"?
        "(SELECT workspace_id FROM users WHERE id="+r+".user_id)":kind==="messages"?
        "(SELECT workspace_id FROM conversations WHERE id="+r+".conversation_id)":r+".workspace_id";
      const active=(r:string)=>ws(r)+" IN (SELECT id FROM workspaces WHERE slug!='axiom-preview')";
      const first=!db.prepare("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name=?").get("mirror_"+kind+"_insert");
      // Only store pointers. Replacing the sequence prevents a late ack from dropping a newer update.
      for(const op of ["insert","update","delete"]){
        const row=op==="delete"?"OLD":"NEW";
        db.exec(`CREATE TRIGGER IF NOT EXISTS mirror_${kind}_${op} ${op==="delete"?"BEFORE":"AFTER"} ${op} ON ${kind}
          WHEN ${active(row)} BEGIN
          INSERT INTO sync_queue(workspace_id,kind,record_id) VALUES(${ws(row)},'${kind}',${row}.${id})
          ON CONFLICT(workspace_id,kind,record_id) DO UPDATE SET seq=excluded.seq;
          END;`);
      }
      if(first) db.exec(`INSERT OR IGNORE INTO sync_queue(workspace_id,kind,record_id)
        SELECT ${ws("r")},'${kind}',r.${id} FROM ${kind} r WHERE ${active("r")}`);
    }
    db.prepare("UPDATE process_runs SET status='interrupted',updated_at=? WHERE status='running'").run(new Date().toISOString());
  }).immediate();
  return (db.prepare("SELECT id FROM sync_identity").get() as {id:string}).id;
}

export async function syncBatch(db:Database.Database,client:Pick<PoolClient,"query">,installation:string){
  const changes=db.prepare(`SELECT q.* FROM sync_queue q LEFT JOIN sync_state s USING(workspace_id)
    WHERE coalesce(s.paused,0)=0 ORDER BY seq LIMIT 64`).all() as Change[];
  const ack:Change[]=[];
  let size=0;
  for(const change of changes){
    const {workspace_id:w,kind,record_id:id}=change;
    if(!Object.hasOwn(fields,kind))throw Error("Unknown sync table");
    const where=kind==="email_verifications"?"user_id IN (SELECT id FROM users WHERE workspace_id=?)":kind==="messages"?"conversation_id IN (SELECT id FROM conversations WHERE workspace_id=?)":
      kind==="workspaces"?"id=?":"workspace_id=?";
    const row=db.prepare("SELECT "+fields[kind]+" FROM "+kind+" WHERE "+key(kind)+"=? AND "+where).get(id,w);
    if(db.prepare("SELECT 1 FROM sync_state WHERE workspace_id=? AND paused=1").get(w))continue;
    if(kind==="process_runs" && row){
      const r=row as Run;
      await client.query(`INSERT INTO axiom_private.process_runs(id,workspace_id,user_id,operation,status,stage,created_at,updated_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO UPDATE SET
        status=excluded.status,stage=excluded.stage,updated_at=excluded.updated_at`,
        [r.id,w,r.user_id,r.operation,r.status,r.stage,r.created_at,r.updated_at]);
    } else if(row){
      const ciphertext=await encryptBytes(serialize({installation,kind,workspace:w,id,row}));
      size+=ciphertext.length;
      await client.query(`INSERT INTO axiom_private.workspace_records(installation,workspace_id,kind,record_id,ciphertext)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT(installation,workspace_id,kind,record_id)
        DO UPDATE SET ciphertext=excluded.ciphertext,updated_at=now()`,[installation,w,kind,id,ciphertext]);
    } else if(kind==="process_runs"){
      await client.query("DELETE FROM axiom_private.process_runs WHERE id=$1 AND workspace_id=$2",[id,w]);
    } else {
      await client.query("DELETE FROM axiom_private.workspace_records WHERE installation=$1 AND workspace_id=$2 AND kind=$3 AND record_id=$4",[installation,w,kind,id]);
    }
    ack.push(change);
    if(size>4*1024*1024)break;
  }
  return ack;
}

export function acknowledge(db:Database.Database,changes:Change[]){
  db.transaction(()=>{
    const remove=db.prepare("DELETE FROM sync_queue WHERE seq=?");
    const mark=db.prepare("INSERT INTO sync_state(workspace_id,last_sync) VALUES(?,?) ON CONFLICT(workspace_id) DO UPDATE SET last_sync=excluded.last_sync");
    for(const {seq} of changes)remove.run(seq);
    for(const w of new Set(changes.map(c=>c.workspace_id)))mark.run(w,new Date().toISOString());
  })();
}

export function connection(url:string){
  const u=new URL(url);
  if(!["postgres:","postgresql:"].includes(u.protocol)||!u.hostname.endsWith(".nhost.run"))throw Error("Invalid Nhost endpoint");
  u.search="";
  return new Pool({connectionString:u.href,ssl:{rejectUnauthorized:true},max:1,connectionTimeoutMillis:10000,
    idleTimeoutMillis:30000,query_timeout:25000});
}

export function startHybrid(db:Database.Database){
  const installation=installQueue(db);
  const url=process.env.NHOST_DATABASE_URL;
  let pool:Pool|undefined;
  let status=url?"Connecting":"Local only";
  let initialized=false,stopped=false,failures=0,lastCheck=0;
  let timer:NodeJS.Timeout|undefined;
  async function tick(){
    let client:PoolClient|undefined;
    let delay=5000;
    try{
      if(!url||stopped)return;
      if(!pool){
        pool=connection(url);
        pool.on("error",()=>{status="Offline · retrying";initialized=false;});
      }
      if(initialized&&Date.now()-lastCheck<60000&&!db.prepare("SELECT 1 FROM sync_queue LEFT JOIN sync_state USING(workspace_id) WHERE coalesce(paused,0)=0 LIMIT 1").get()){
        delay=5000;return;
      }
      client=await pool.connect();
      await client.query("BEGIN");
      await client.query("SET LOCAL statement_timeout = 20000");
      if(!initialized)await client.query(cloudSchema);
      const changes=await syncBatch(db,client,installation);
      await client.query("COMMIT");
      if(stopped)return;
      acknowledge(db,changes);
      initialized=true;status="Connected";failures=0;lastCheck=Date.now();
      if(changes.length)delay=300;
    }catch{
      status="Offline · retrying";initialized=false;
      delay=Math.min(60000,2000*2**Math.min(++failures,5));
      client?.release(true);client=undefined;
    }finally{
      client?.release();
      if(!stopped&&url)timer=setTimeout(tick,delay).unref();
    }
  }
  if(url)timer=setTimeout(tick,500).unref();
  return {
    state(w:number){
      const state=db.prepare("SELECT paused,last_sync FROM sync_state WHERE workspace_id=?").get(w) as {paused:number;last_sync:string}|undefined;
      const pending=(db.prepare("SELECT count(*) n FROM sync_queue WHERE workspace_id=?").get(w) as {n:number}).n;
      const runs=db.prepare("SELECT operation,status,stage,updated_at FROM process_runs WHERE workspace_id=? ORDER BY updated_at DESC LIMIT 10").all(w);
      return {configured:!!url,paused:!!state?.paused,status:state?.paused?"Paused":status,pending,lastSync:state?.last_sync,runs};
    },
    pause(w:number,paused:boolean){
      db.prepare("INSERT INTO sync_state(workspace_id,paused) VALUES(?,?) ON CONFLICT(workspace_id) DO UPDATE SET paused=excluded.paused").run(w,+paused);
    },
    stop(){stopped=true;clearTimeout(timer);void pool?.end();}
  };
}
