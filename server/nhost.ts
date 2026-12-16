import {startHybrid} from "./hybrid.js";
import {randomUUID} from "node:crypto";
import type Database from "better-sqlite3";
import type {Express,RequestHandler} from "express";
import type {AuthRequest} from "./auth.js";

// Called after authentication. Do not persist URLs, request bodies or raw exception messages.
export function trackOperations(db:Database.Database,authenticate:RequestHandler):RequestHandler{
  return (req:AuthRequest,res,next)=>authenticate(req,res,err=>{
    if(err)return next(err);
    const a=req.auth!;
    const route=req.originalUrl.split("?")[0];
    if(res.locals.run || a.workspaceSlug==="axiom-preview" || !/^\/api\/(member-review|documents|chat|ma|workflows|matters|feedback)(\/|$)/.test(route)
      || (req.method==="GET"&&!/\/export-|\/pdf\//.test(route)))return next();
    const operation=req.method+" "+route.split("/").slice(2,4).map(p=>/^[a-z-]{1,32}$/.test(p)?p:"item").join("/");
    const now=new Date().toISOString();
    const id=randomUUID();
    res.locals.run=id;
    db.prepare("INSERT INTO process_runs VALUES(?,?,?,?,?,?,?,?)").run(id,a.workspaceId,a.userId,operation,"running",null,now,now);
    res.once("close",()=>{
      if(!db.open)return;
      const status=!res.writableFinished?"cancelled":res.statusCode>=400||res.locals.failed?"failed":"completed";
      db.prepare("UPDATE process_runs SET status=?,updated_at=? WHERE id=?").run(status,new Date().toISOString(),id);
    });
    next();
  });
}

export function mountNhost(app:Express,authenticate:RequestHandler,admin:RequestHandler,db:Database.Database){
  const hybrid=startHybrid(db);
  app.get("/api/admin/nhost",authenticate,admin,(req:AuthRequest,res)=>{
    res.set("Cache-Control","no-store");
    if(req.auth!.workspaceSlug==="axiom-preview")return res.json({configured:false,status:"Demo · local only",runs:[]});
    res.json(hybrid.state(req.auth!.workspaceId));
  });
  app.patch("/api/admin/nhost",authenticate,admin,(req:AuthRequest,res)=>{
    const a=req.auth!;
    if(a.role!=="owner"||a.workspaceSlug==="axiom-preview")return res.sendStatus(403);
    if(typeof req.body?.paused!=="boolean")return res.sendStatus(400);
    db.transaction(()=>{
      hybrid.pause(a.workspaceId,req.body.paused);
      db.prepare("INSERT INTO workspace_admin_events(workspace_id,actor_user_id,action,target,created_at) VALUES(?,?,?,?,?)")
        .run(a.workspaceId,a.userId,req.body.paused?"sync_paused":"sync_resumed","Nhost",new Date().toISOString());
    })();
    res.set("Cache-Control","no-store").json(hybrid.state(a.workspaceId));
  });
  return hybrid;
}
