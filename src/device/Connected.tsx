import {useEffect,useState} from "react"
import PortalAccess,{Wordmark,type Session} from "../components/PortalAccess"
import {Orb} from "../components/Orb"
import Device from "./Device"
async function post(path:string,data={}){
 const r=await fetch("/api/"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)})
 if(r.status===401)return null
 if(!r.ok)throw Error("Portal unavailable")
 return r.json()
}
type Account={id:number,email:string,slug:string,blocked:boolean,verified:boolean,last_login:string}
function Admin({logout}:{logout:()=>void}){
 const [users,set]=useState<Account[]>([]),[error,show]=useState("")
 async function refresh(action="",id=0){
 try{const result=await post("admin",{action,id});if(!result)location.reload();else set(result);show("")}catch{show("Unable to update users. Try again.")}}
 useEffect(()=>{void refresh()},[])
 return <main style={{maxWidth:1100,margin:"auto",padding:"4vw",color:"#103e33"}}>
 <Wordmark/><h1>Workspace administration</h1>
 <div className="device-bar"><button onClick={()=>refresh()}>Refresh</button><button onClick={logout}>Sign out</button></div>
 <p>{error||users.length+" recent registrations"}</p>
 {users.map(u=><section key={u.id} style={{background:"white",border:"1px solid #cee4dc",padding:20,borderRadius:16,marginBlock:12,overflowWrap:"anywhere"}}>
 <strong>{u.email}</strong> · {u.slug}<p>{u.blocked?"Blocked":u.verified?"Verified":"Awaiting verification"} · {u.last_login?"Last login "+new Date(u.last_login).toLocaleString():"No logins"}</p>
 <div className="device-bar"><button onClick={()=>refresh(u.blocked?"unblock":"block",u.id)}>{u.blocked?"Unblock":"Block"}</button><button onClick={()=>refresh("logout",u.id)}>End session</button></div></section>)}
 </main>
}
export default function Connected(){
 const [welcome,reveal]=useState(false)
 useEffect(()=>{if(welcome){const timer=setTimeout(()=>reveal(false),1450);return ()=>clearTimeout(timer)}},[welcome])
 const [session,set]=useState<Session|null|undefined>(location.hash.includes("verify=")?null:undefined)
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
 return <>{welcome&&<div className="login-reveal" aria-hidden="true"><Orb welcome/><Wordmark/><span className="welcome-rule"/></div>}{session.user.role==="member"?<Device account={session.user.email} signOut={logout}/>:<Admin logout={logout}/>}</>
}
