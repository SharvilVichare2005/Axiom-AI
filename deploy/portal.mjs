import {jwtVerify,createRemoteJWKSet} from "jose"
const googleKeys=createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"))
import pg from 'pg'
import {mail} from './smtp.mjs'
import {createHash,randomBytes} from 'node:crypto'
import {Buffer} from 'node:buffer'
const hash=x=>createHash("sha256").update(x).digest("hex")
const random=()=>randomBytes(32).toString("hex")
const json=(body,status=200,cookie)=>Response.json(body,{status,headers:{"Cache-Control":"no-store",...(cookie?{"Set-Cookie":"__Host-axiom="+cookie+"; Secure; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200"}:{})}})
const fail=(error,status=400)=>json({error},status)
async function password(p,salt){
 const key=await crypto.subtle.importKey("raw",Buffer.from(p),"PBKDF2",false,["deriveBits"])
 return Buffer.from(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:Buffer.from(salt),iterations:100000},key,256)).toString("hex")
}
async function remote(input){
 const u=new URL(input)
 if(u.protocol!=="https:"||u.username||u.password||u.port||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)||/\.(local|internal|localhost|arpa|invalid|test|home|workers\.dev)$/.test(u.hostname))return fail("Use a public HTTPS page.")
 const r=await fetch(u,{redirect:"manual",signal:AbortSignal.timeout(12000)})
 const type=r.headers.get("content-type")||""
 if(!r.ok||!r.body||!/^((text\/(plain|html))|application\/pdf)\b/i.test(type))return fail("Use the final direct link to a public HTML, text or PDF file.")
 let size=0,blocks=[]
 for await(const chunk of r.body){
 if((size+=chunk.length)>5000000)return fail("Import limit is 5 MB.")
 blocks.push(chunk)
 }
 if(type.includes("html")){
 let value="",hidden=0
 const page=new HTMLRewriter().on("script,style,noscript,svg,template,title",{element(e){hidden++;e.onEndTag(()=>hidden--)}}).on("*",{element(e){if(!hidden&&/^(p|br|li|h\d|div|tr|td)$/.test(e.tagName))value+="\n"}}).onDocument({text(t){if(!hidden)value+=t.text}}).transform(new Response(new Blob(blocks),{headers:{"content-type":type}}))
 await page.arrayBuffer()
 if(!value.trim())return fail("No readable text. Paste the agreement instead.")
 blocks=[value.trim()]
 }
 return new Response(new Blob(blocks),{headers:{"Content-Type":type.includes("pdf")?"application/pdf":"text/plain","X-Content-Type-Options":"nosniff","Cache-Control":"no-store"}})
}
export default {async fetch(req,env,ctx){
 const url=new URL(req.url),path=url.pathname.slice(5)
 if(req.method==="GET"&&path.startsWith("models/")){
 const resource=path.slice(7)
 if(!/^(?:Qwen2\.5-(?:1\.5|7)B-Instruct|Qwen3\.5-4B)-q4f(?:16|32)_1-MLC\/resolve\/main\/(?:mlc-chat-config\.json|tokenizer(?:_config)?\.json|tokenizer\.model|vocab\.json|merges\.txt|(?:tensor|ndarray)-cache\.json|params_shard_\d+\.bin)$/.test(resource))return fail("Unknown model.",404)
 const response=await fetch("https://huggingface.co/mlc-ai/"+resource,{redirect:"follow"})
 if(!response.ok)return fail("Model file unavailable.",response.status)
 return new Response(response.body,{headers:{"Content-Type":resource.endsWith(".json")?"application/json":"application/octet-stream","Cache-Control":"public, max-age=86400","X-Content-Type-Options":"nosniff"}})
 }
 if(!env.DB)return fail("Portal setup pending.",503)
 const publicOrigin=req.headers.get("Origin")
 if(req.method!=="POST"||(publicOrigin!==url.origin&&publicOrigin!=="https://axiomai.pages.dev"))return fail("Invalid request.",403)
 if(path==="google-config")return json({clientId:env.GOOGLE_CLIENT_ID||""})
 const upload=path==="store-file"
 const pdf=path==="report"||path==="archive"
 if(upload&&(!req.headers.get("content-type")?.startsWith("multipart/form-data;")||!(Number(req.headers.get("content-length"))<=22500000)))return fail("File too large.")
 if(!upload&&(req.headers.get("content-type")!==(pdf?"application/pdf":"application/json")||!(Number(req.headers.get("content-length"))<=(pdf?1500000:path==="save-chat"?1000000:path==="infer"?60000:8192))))return fail("Invalid request size.")
 let released=false
 const db=new pg.Client({connectionString:env.DB,ssl:{rejectUnauthorized:true},connectionTimeoutMillis:8000})
 const q=async(sql,...args)=>(await db.query(sql.replaceAll("@users","axiom_private.portal_accounts"),args)).rows
 try{
 const b=pdf||upload?{}:await req.json()
 const sid=hash(req.headers.get("Cookie")?.match(/(?:^|; )__Host-axiom=([a-f0-9]{64})(?:;|$)/)?.[1]||"")
 await db.connect()
 async function limit(k,n){
 const rows=await q("insert into axiom_private.portal_limits as l values($1,1,now()+interval '1 hour') on conflict(k) do update set n=case when l.until_at<now() then 1 else l.n+1 end,until_at=case when l.until_at<now() then excluded.until_at else l.until_at end returning n",hash(k))
 if(rows[0].n>n)throw new RangeError()
 if(Math.random()<.02)await q("delete from axiom_private.portal_limits where until_at<now()")
 }
 const owner=env.FROM.toLowerCase()
 if(path==="auth/reset"){
 await limit("reset-ip"+req.headers.get("CF-Connecting-IP"),15)
 const role=b.admin?"admin":"member"
 if(b.token){
 const p=String(b.password||"")
 if(p.length<12||p.length>256||!/[a-z]/.test(p)||!/[A-Z]/.test(p)||!/[0-9]/.test(p)||!/[^a-zA-Z0-9]/.test(p))return fail("Use 12+ characters with upper and lowercase letters, a number and a symbol.")
 const key=hash(String(b.token))
 const [a]=await q("select email from @users where token=$1 and verified and not blocked and role=$2 and deadline>now()",key,role)
 if(a){
 const [done]=await q("update @users set pass=$1,token=null,deadline=null,session_id=null,expires=null where token=$2 and verified and not blocked and role=$3 and deadline>now() returning id",await password(p,a.email),key,role)
 if(done)return json({ok:true})
 }
 return fail("Link expired or already used. Request a new one.")
 }
 const email=String(b.email||"").trim().toLowerCase(),token=random()
 await limit("reset-mail"+email,3)
 const [a]=await q("update @users set token=$1,deadline=now()+interval '20 minutes' where email=$2 and role=$3 and verified and not blocked returning id",hash(token),email,role)
 if(a)ctx.waitUntil(mail(env,email,publicOrigin+(b.admin?"/admin":"/")+"#reset="+token))
 return json({ok:true})
 }
 if(path==="google"){
 if(!env.GOOGLE_CLIENT_ID)return fail("Google sign-in is not configured.")
 await limit("google"+req.headers.get("CF-Connecting-IP"),40)
 let identity
 try{identity=(await jwtVerify(String(b.credential),googleKeys,{algorithms:["RS256"],audience:env.GOOGLE_CLIENT_ID,issuer:["accounts.google.com","https://accounts.google.com"],requiredClaims:["exp","iat","sub"]})).payload}catch{return fail("Invalid Google credential.",401)}
 const email=String(identity.email).toLowerCase()
 if(identity.email_verified!==true||email===owner||!email.endsWith("@gmail.com"))return fail("Use a personal Gmail address or sign in with your password.")
 const session=random()
 const [account]=await q("insert into @users as a(email,slug,pass,role,verified,google_sub,session_id,expires,last_login) values($1,$2,$3,'member',true,$4,$5,now()+interval '12 hours',now()) on conflict(email) do update set google_sub=excluded.google_sub,session_id=excluded.session_id,expires=excluded.expires,last_login=now() where a.role='member' and a.verified and not a.blocked and (a.google_sub is null or a.google_sub=excluded.google_sub) returning id",email,"user-"+random().slice(0,10),random(),identity.sub,hash(session))
 if(!account)return fail("Use your existing portal or contact the owner.",403)
 return json({ok:true},200,session)
 }
 if(path==="join-admin"){
 await limit("join"+req.headers.get("CF-Connecting-IP"),20)
 const slug=String(b.slug||"").toLowerCase(),p=String(b.password||"")
 if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)||slug.length<2||slug.length>48||p.length<12||p.length>256)return fail("Check workspace ID and password.")
 const session=random()
 await q("begin")
 try{
 const [invite]=await q("delete from axiom_private.admin_invites where digest=$1 and expires>now() returning email",hash(String(b.token)))
 if(!invite||invite.email===owner){await q("rollback");return fail("Invitation expired, cancelled or already used.")}
 const pass=await password(p,invite.email)
 const [accepted]=await q("insert into @users as a(email,slug,role,pass,verified,session_id,expires,last_login) values($1,$2,'admin',$3,true,$4,now()+interval '12 hours',now()) on conflict(email) do update set role='admin',verified=true,token=null,session_id=excluded.session_id,expires=excluded.expires,last_login=now(),slug=excluded.slug,pass=excluded.pass where a.role='member' and not a.blocked and (not a.verified or (a.slug=excluded.slug and a.pass=excluded.pass)) returning id",invite.email,slug,pass,hash(session))
 if(!accepted){await q("rollback");return fail("Use your existing workspace ID and password, or contact the owner.")}
 await q("commit")
 return json({ok:true},200,session)
 }catch(e){await q("rollback");throw e}
 }
 if(["auth/register","auth/login","auth/verify-email","auth/resend-verification"].includes(path)){
 await limit("auth"+req.headers.get("CF-Connecting-IP"),40)
 const email=String(b.email||"").trim().toLowerCase(),slug=String(b.workspaceSlug||"").toLowerCase(),p=String(b.password||"")
 const session=random()
 let a
 if(path==="auth/verify-email"){
 const digest=hash(String(b.token))
 const expired="This link expired or was already used. Go back to sign in to request a new link."
 const [pending]=await q("select email,session_id from @users where token=$1 and deadline>now() and not verified and not blocked",digest)
 if(!pending)return fail(expired)
 let proof=null
 if(pending.session_id!==sid){
   if(!p||p.length>256)return json({needsPassword:true,error:"You opened the link in a different browser. Confirm your Axiom password to continue."},403)
   await limit("verify"+digest,8)
   proof=await password(p,pending.email)
 }
 ;[a]=await q("update @users set verified=true,token=null,session_id=$4,expires=now()+interval '12 hours',last_login=now() where token=$1 and deadline>now() and not verified and not blocked and (session_id=$2 or pass=$3) returning *",digest,sid,proof,hash(session))
 if(!a)return json({needsPassword:true,error:"Check your password and use the newest verification link."},403)
 }else{
 if(!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)||email.length>254||!/^[-a-z0-9]{2,48}$/.test(slug)||p.length<12||p.length>256)return fail("Check email, workspace ID and password (12-256 characters).")
 const role=email===owner?"admin":(await q("select role from @users where email=$1",email))[0]?.role||"member",portal=role==="admin"?"admin":"user"
 if(b.portal!==portal)return json({requiredPortal:portal,error:"Please use the "+portal+" portal."},403)
 await limit(email,15)
 const pass=await password(p,email)
 if(path==="auth/register"){
 if(!/[a-z]/.test(p)||!/[A-Z]/.test(p)||!/[0-9]/.test(p)||!/[^a-zA-Z0-9]/.test(p))return fail("Include uppercase, lowercase, a number and a symbol.")
 await q("insert into @users as a(email,slug,pass,role) values($1,$2,$3,$4) on conflict(email) do update set slug=excluded.slug,pass=excluded.pass,token=null,session_id=null where not a.verified and not a.blocked and (a.deadline is null or a.deadline<now())",email,slug,pass,role)
 }
 ;[a]=await q("select * from @users where email=$1 and slug=$2 and pass=$3 and not blocked",email,slug,pass)
 if(!a)return fail("Check your credentials or contact the administrator.",401)
 if(!a.verified){
 await limit("send"+email,4);await limit("mail",80)
 const token=random()
 await q("update @users set token=$1,deadline=now()+interval '30 minutes',session_id=$2 where id=$3 and not verified",hash(token),hash(session),a.id)
 await mail(env,email,publicOrigin+(portal==="admin"?"/admin":"/")+"#verify="+token)
 return json({verificationRequired:true,user:{email,workspaceSlug:slug},portal,delivery:"smtp"},200,session)
 }
 }
 if(path!=="auth/verify-email")await q("update @users set session_id=$1,expires=now()+interval '12 hours',last_login=now() where id=$2 and not blocked",hash(session),a.id)
 return json({user:{email:a.email,id:a.id,workspaceSlug:a.slug,role:a.role,isOwner:a.email===owner&&a.role==="admin"}},200,session)
 }
 const [user]=await q('select id,email,slug as "workspaceSlug",role from @users where session_id=$1 and verified and not blocked and expires>now()',sid)
 if(!user)return fail("Sign in again.",401)
 user.isOwner=user.email===owner&&user.role==="admin"
 if(path==="team"){
 if(!user.isOwner)return fail("Owner access required.",403)
 const email=String(b.email||"").trim().toLowerCase()
 if(b.action){
 if(email===owner||email.length>254||!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))return fail("Enter a different, valid email address.")
 if(b.action==="invite"){
 await limit("admin-invites",10);await limit("mail",80)
 if((await q("select id from @users where email=$1 and (role='admin' or blocked)",email)).length)return fail("Already an administrator or blocked.")
 const token=random()
 await q("insert into axiom_private.admin_invites values($1,$2,now()+interval '24 hours') on conflict(email) do update set digest=excluded.digest,expires=excluded.expires",email,hash(token))
 try{await mail(env,email,publicOrigin+"/admin#adminInvite="+token,null,null,true)}
 catch(e){await q("delete from axiom_private.admin_invites where digest=$1",hash(token));throw e}
 }else if(b.action==="remove"){
 await q("with cancelled as (delete from axiom_private.admin_invites where email=$1 returning email) update @users set role='member',session_id=null,expires=null,token=null where email=$1 and role='admin'",email)
 }else if(b.action==="cancel")await q("delete from axiom_private.admin_invites where email=$1",email)
 else return fail("Unknown action.")
 }
 return json(await q("select email,false as pending from @users where role='admin' and email<>$1 union all select email,true from axiom_private.admin_invites where expires>now() and email<>$1 order by email",owner))
 }
 if(path==="session")return json({user})
 if(path==="logout"){await q("update @users set session_id=null where session_id=$1",sid);return json({ok:true},200,"deleted")}
 if(path==="controls"){
 if(!user.isOwner||!["import","email","uploads","inference"].includes(b.feature)||typeof b.enabled!=="boolean")return fail("Owner required.",403)
 await q("insert into axiom_private.portal_controls values($1,$2) on conflict(feature) do update set enabled=excluded.enabled",b.feature,b.enabled)
 return json({ok:true})
 }
 const feature=path==="infer"?"inference":upload?"uploads":path==="import"?"import":["report","resend"].includes(path)?"email":null
 if(feature&&(await q("select feature from axiom_private.portal_controls where feature=$1 and not enabled",feature)).length)return fail("Disabled by owner.",403)
 if(path==="infer"){
 if(!env.AI)return fail("Hosted model unavailable. Choose Lite or Evidence only.",503)
 if(typeof b.system!=="string"||typeof b.input!=="string"||!b.input.trim()||b.input.length+b.system.length>32000)return fail("Select a shorter passage or use local mode.")
 await limit("infer:"+user.id,64)
 await limit("inference-total",240)
 await db.end()
 released=true
 const started=Date.now()
 const model="@cf/meta/llama-3.1-8b-instruct-fp8-fast"
 let outcome="unavailable"
 try{
 const group=b.schema&&Object.keys(b.schema.properties||{})[0]
 const fields=group==="findings"?{source:{type:"integer"},quote:{type:"string"},finding:{type:"string"},risk:{type:"string"}}:{risk:{type:"string"},proposedWording:{type:"string"},verificationQuestion:{type:"string"}}
 const schema={type:"object",properties:{[group]:{type:"array",items:group==="approved"?{type:"integer"}:{type:"object",properties:fields,required:Object.keys(fields)}}},required:[group]}
 if(b.schema&&!["findings","approved","solutions"].includes(group))return fail("Unsupported format.")
 const result=await env.AI.run(model,{messages:[{role:"system",content:b.system+(b.schema?" Return a JSON object with an array named "+group+" populated from the supplied excerpts.":"")},{role:"user",content:b.input}],max_tokens:1400,temperature:0.1,...(b.schema?{response_format:{type:"json_schema",json_schema:schema}}:{})})
 const answer=typeof result.response==="string"?result.response:JSON.stringify(result.response)
 if(!answer)return fail("Empty model response.",503)
 outcome="ok"
 return json({answer})
 }catch{return fail("Hosted AI unavailable or quota reached. Select Lite or Evidence only.",503)}
 finally{console.log(JSON.stringify({event:"inference",model,outcome,elapsedMs:Date.now()-started,structured:!!b.schema}))}
 }
 if(upload){
 const form=await req.formData(),file=form.get("file"),text=form.get("text"),source=String(form.get("source")||"")
 if(!file?.size||file.size>20971520||typeof text!=="string"||!text.trim()||text.length>200000||source.length>4096)return fail("Invalid file.")
 await limit("files"+user.id,30)
 const [row]=await q("insert into axiom_private.portal_docs(account_id,name,source,body,extracted) values($1,$2,$3,$4,$5) returning id",user.id,file.name.slice(0,240),source,Buffer.from(await file.arrayBuffer()),text)
 return json(row)
 }
 if(path==="library"){
 const docs=await q("select id,name,source,extracted as text from axiom_private.portal_docs where account_id=$1 and id>$2 order by id limit 10",user.id,b.after||0)
 const chats=b.after?[]:await q("select content from axiom_private.portal_chats where account_id=$1 order by updated desc",user.id)
 return json({docs,chats:chats.map(x=>x.content)})
 }
 if(path==="save-chat"){
 await q("insert into axiom_private.portal_chats values($1,$2,$3,now()) on conflict(account_id,id) do update set content=excluded.content,updated=now()",user.id,b.id,JSON.stringify(b))
 return json({ok:true})
 }
 if(path==="delete-file"){
 await q("delete from axiom_private.portal_docs where id=$1 and account_id=$2",b.id,user.id)
 return json({ok:true})
 }
 if(path==="original"){
 const report=b.kind==="report"
 const [row]=await q("select "+(report?"pdf":"body")+" as bytes from axiom_private."+(report?"portal_reports":"portal_docs")+" where id=$1 and (account_id=$2 or $3::boolean)",b.id,user.id,user.role==="admin")
 if(!row)return fail("Unavailable",404)
 return new Response(row.bytes,{headers:{"Content-Type":"application/octet-stream","Content-Disposition":"attachment","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})
 }
 if(path==="dashboard"){
 if(user.role!=="admin")return fail("Administrator required.",403)
 const members=await q("select id,email,slug,role,verified,blocked,last_login,case when expires>now() and session_id is not null and verified then 1 else 0 end as sessions from @users order by last_login desc nulls last,id desc")
 const invitations=user.isOwner?await q("select email from axiom_private.admin_invites where expires>now()"):[]
 const files=await q("select account_id,id,name,source,created,'file' as kind from axiom_private.portal_docs union all select account_id,id,title,'',created,'report' from axiom_private.portal_reports order by created desc")
 const controls=Object.fromEntries((await q("select feature,enabled from axiom_private.portal_controls")).map(x=>[x.feature,x.enabled]))
 return json({members:members.map(m=>({...m,role:m.email===owner?'owner':m.role,displayName:m.slug,pendingVerification:!m.verified,blockedAt:m.blocked})),invitations,files,controls})
 }
 if(path==="admin"&&user.role!=="admin")return fail("Administrator required.",403)
 if(path==="admin"&&user.role==="admin"){
 if(["block","unblock","logout"].includes(b.action))await q("update @users set session_id=null,blocked=case when $2='logout' then blocked else $2='block' end where id=$1 and role='member'",b.id,b.action)
 return json(await q("select id,email,slug,verified,blocked,last_login from @users where role='member' order by id desc limit 500"))
 }
 if(path==="import"){await limit("url"+user.id,30);return await remote(b.url)}
 if(path==="history")return json(await q("select id,title,created from axiom_private.portal_reports where account_id=$1 and id<$2 order by id desc limit 21",user.id,b.before||2147483647))
 if(path==="remove-report"){
 await q("delete from axiom_private.portal_reports where account_id=$1 and id=$2",user.id,b.id)
 return json({ok:true})
 }
 if(pdf||path==="download"||path==="resend"){
 let data
 if(pdf)data=Buffer.from(await req.arrayBuffer())
 else{
 const [row]=await q("select pdf from axiom_private.portal_reports where account_id=$1 and id=$2",user.id,b.id)
 if(!row)return fail("Report unavailable.",404)
 data=row.pdf
 if(path==="download")return new Response(data,{headers:{"Content-Type":"application/pdf","Cache-Control":"private, no-store","Content-Disposition":"attachment; filename=Axiom-review.pdf"}})
 }
 if(data.subarray(0,5).toString()!=="%PDF-")return fail("Invalid PDF.")
 if(path==="archive"){
 await limit("archive"+user.id,20)
 const title=decodeURIComponent(req.headers.get("X-Title")||"Contract review").slice(0,220)
 await q("insert into axiom_private.portal_reports(account_id,title,pdf) values($1,$2,$3)",user.id,title,data)
 return json({ok:true})
 }
 await limit("report"+user.id,6);await limit("mail",80)
 const recipient=req.headers.get("X-Client-Email")
 if(recipient!==null){
 if(recipient.length>254||!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(recipient))return fail("Invalid recipient.")
 const note=Buffer.from(req.headers.get("X-Client-Message")||"","base64").toString("utf8").trim()
 if(!note||note.length>1000)return fail("Invalid message.")
 await limit("client-ip"+req.headers.get("CF-Connecting-IP"),10)
 await limit("client-to"+recipient.toLowerCase(),4)
 await mail(env,recipient,null,data,{sender:user.email,note})
 }else await mail(env,user.email,null,data)
 return json({ok:true})
 }
 return fail("Unknown action.",404)
 }catch(e){
 if(e instanceof RangeError)return fail("Try again later.",429)
 console.log("Portal failure",e.name,e.code,/^SMTP \d+$/.test(e.message)?e.message:"")
 return fail("Service unavailable. Try again shortly.",503)
 }finally{if(!released)ctx.waitUntil(db.end().catch(()=>{}))}
}}
