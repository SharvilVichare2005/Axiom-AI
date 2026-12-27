import WorkspaceAdminPanel from "../components/WorkspaceAdminPanel"
import {Grid2X2,Menu,LogOut,ChevronRight,MessageSquare} from "lucide-react"
import {useEffect,useState} from "react"
import PortalAccess,{Wordmark,type Session} from "../components/PortalAccess"
import {Orb} from "../components/Orb"
import Device from "./Device"
async function post(path:string,data={}){
 const r=await fetch("/api/"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)})
 if(r.status===401)return null
 if(!r.ok)throw Error((await r.json()).error||"Portal unavailable")
 return r.json()
}
function Team(){
 const [rows,set]=useState<{email:string,pending:boolean}[]>([]),[note,show]=useState(""),[busy,lock]=useState(false)
 async function update(action="",email=""){
 lock(true)
 try{
 const result=await post("team",{action,email})
 if(!result)return location.reload()
 set(result);show(action==="invite"?"Invitation sent. The link expires in 24 hours.":action?"Access updated.":"")
 }catch(e){show(e instanceof Error?e.message:"Try again.")}finally{lock(false)}
 }
 useEffect(()=>{void update()},[])
 return <section style={{background:"white",borderRadius:18,padding:22,marginBlock:24}}>
 <h2>Administrator access</h2>
 <p>Only you can invite or remove administrators. They can manage all user accounts.</p>
 <form className="device-bar" onSubmit={e=>{e.preventDefault();const email=String(new FormData(e.currentTarget).get("email"));if(confirm("Invite "+email+" to manage all users?"))void update("invite",email)}}>
 <input required name="email" type="email" placeholder="Administrator email" aria-label="Administrator email" style={{padding:12,borderRadius:10,border:"1px solid #ccdcd5",maxWidth:"100%"}}/>
 <button disabled={busy}>Invite admin</button><button type="button" disabled={busy} onClick={()=>update()}>Refresh list</button></form>
 <p role="status">{note}</p>
 {rows.map(r=><div className="device-bar" key={r.email}><strong>{r.email}</strong>{r.pending?"Pending":"Admin"}
 <button disabled={busy} onClick={()=>{if(confirm(r.pending?"Cancel this invitation?":"End this session and return "+r.email+" to user access?"))void update(r.pending?"cancel":"remove",r.email)}}>{r.pending?"Cancel invitation":"Remove admin"}</button></div>)}
 </section>
}
function Join({token}:{token:string}){
 const [error,show]=useState(""),[busy,lock]=useState(false)
 return <main className="access-body" style={{minHeight:"100vh"}}><form className="access-form" onSubmit={async e=>{
 e.preventDefault();lock(true)
 try{await post("join-admin",{token,...Object.fromEntries(new FormData(e.currentTarget))});location.replace("/admin")}
 catch(err){show(err instanceof Error?err.message:"Try again.");lock(false)}
 }}>
 <Wordmark/><h1>Accept admin invitation</h1>
 <p>Already registered? Enter your current workspace ID and password. Otherwise choose new credentials for the invited email.</p>
 <label>Workspace ID<span className="field"><input required name="slug" minLength={2} maxLength={48} placeholder="e.g. swami1"/></span></label>
 <label>Password<span className="field"><input required name="password" type="password" minLength={12} maxLength={256} placeholder="At least 12 characters"/></span></label>
 <p role="alert">{error}</p><button className="access-primary" disabled={busy}>Accept invitation</button></form></main>
}
async function dashboardApi(path:string,init?:RequestInit){
 const action=path.match(/^\/api\/auth\/members\/(\d+)\/access$/)
 const data=action?{id:Number(action[1]),...JSON.parse(String(init?.body))}:{}
 return fetch(action?"/api/admin":path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)})
}
function Admin({logout,user}:{logout:()=>void,user:Session["user"]}){
 const [mobile,toggle]=useState(false)
 const role=user.isOwner?"owner":"admin"
 return <div className="workspace-shell">
 <aside className={"sidebar "+(mobile?"open":"")}>
 <div className="side-brand"><Wordmark/></div>
 <nav className="side-nav screenshot-nav"><div className="nav-section"><span className="side-label">Workspace</span>
 <button className="side-link selected" onClick={()=>{toggle(false);document.querySelector<HTMLButtonElement>(".adm-tabs button")?.click()}}><Grid2X2 size={17}/>Admin dashboard</button>
 <a className="side-link" href="/?device" target="_blank" rel="noopener"><MessageSquare size={17}/>Review workspace</a></div></nav>
 <button className="profile" onClick={logout} aria-label="Sign out"><span className="profile-avatar">{user.email.slice(0,2).toUpperCase()}</span><span className="profile-copy"><b>{user.email}</b><small>{role}</small></span><LogOut size={17}/></button>
 </aside>
 {mobile&&<button className="scrim" onClick={()=>toggle(false)}/>}
 <main className="main-area">
 <header className="topbar"><div className="top-title"><button className="mobile menu-button" onClick={()=>toggle(true)} aria-label="Open navigation"><Menu size={18}/></button>
 <h1><span>{user.workspaceSlug}</span><ChevronRight size={15}/>Admin dashboard</h1></div><button className="outline-button" onClick={logout}>Sign out</button></header>
 <WorkspaceAdminPanel api={dashboardApi} workspaceSlug={user.workspaceSlug} role={role} userId={user.id} team={user.isOwner?<Team/>:null}/>
 </main></div>
}
export default function Connected(){
 const token=new URLSearchParams(location.hash.slice(1)).get("adminInvite")
 return token?<Join token={token}/>:<Portal/>
}
function Portal(){
 const [welcome,reveal]=useState(false)
 useEffect(()=>{if(welcome){const timer=setTimeout(()=>reveal(false),1450);return ()=>clearTimeout(timer)}},[welcome])
 const [session,set]=useState<Session|null|undefined>(/verify=|reset=/.test(location.hash)?null:undefined)
 const [error,show]=useState("")
 useEffect(()=>{
 if(session===null)return
 let live=true
 async function check(){try{const next=await post("session");if(live){if(session&&next?.user.id!==session.user.id)location.reload();else set(next)}}catch{if(live&&!session)show("Cannot connect. Refresh to retry.")}}
 if(!session)void check()
 const timer=setInterval(check,60000)
 return ()=>{live=false;clearInterval(timer)}
 },[session?.user.id])
 async function logout(){try{await post("logout");location.reload()}catch{alert("Sign out failed. Please retry.")}}
 if(session===undefined)return <div className="opening">{error||"Opening Axiom..."}</div>
 if(!session)return <PortalAccess onSession={s=>{reveal(!matchMedia("(prefers-reduced-motion: reduce)").matches);set(s)}}/>
 return <>{welcome&&<div className="login-reveal" aria-hidden="true"><Orb welcome/><Wordmark/><span className="welcome-rule"/></div>}{session.user.role==="member"?<Device account={session.user.email} signOut={logout}/>:<Admin user={session.user} logout={logout}/>}</>
}
