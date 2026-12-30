import {ContourWelcome} from "./components/AxiomMark"
import {Wordmark} from "./components/PortalAccess"
import "./styles.css"
import "./portals.css"
import MemberChat from "./components/MemberChat"
import "./horizon.css"
import {createRoot} from "react-dom/client"
import {useState,useEffect} from "react"
import {ReportStage} from "./components/ReportStage"
import "./components/MemberChat.css"
import "./components/TimeMachine.css"
import "./device/device.css"
import "./motion.css"
const pages=["Agent review","AI chat","Upload","Time Machine","Report history","Admin"]
const stages=["Document overview","Clause analysis","Risk assessment","Proposed changes"]
const lines=["Northstar Services · Invoice terms · ₹1,00,000","Payment is due 30 days after receipt.\n\n> All overdue balances accrue interest at 5% per month. [1]","**High risk** — The clause also covers disputed invoices.","Limit interest to undisputed overdue amounts. Pause charges while a dispute is open."]
export function Demo({page}:{page:number}){
 const [step,next]=useState(matchMedia("(prefers-reduced-motion: reduce)").matches?4:0)
 const [delay,set]=useState(3)
 useEffect(()=>{if(step>=4||page>2)return;const id=setTimeout(()=>next(step+1),page===0?1750:600);return()=>clearTimeout(id)},[step,page])
 if(page===0)return <div className="mr"><div className="reader-tabs">{stages.map((n,i)=><button key={n} data-processing={step===i} onClick={()=>next(i)}>{i+1} · {n}</button>)}</div>{stages.map((name,i)=><ReportStage key={i} index={i} name={name} running={step===i} content={i<step?lines[i]:undefined}/>)}</div>
 if(page===1)return <div><p>What happens if I pay one month late?</p>{step<3?<div className="mc-wait"><span className="ax-bars"><i/><i/><i/><i/></span> Reading clause 4.2…</div>:<div className="answer-rich"><h2>One month late</h2><p>At 5% monthly, the interest on ₹1,00,000 is <strong>₹5,000</strong>.</p><blockquote>All overdue balances accrue interest at 5% per month.</blockquote><h3>Suggested action</h3><p>Ask for an exception for disputed invoices.</p></div>}</div>
 if(page===2)return <div className="mc-chips">{step<4?<button className="ax-processing">Reading Northstar.pdf…</button>:<button key="done">✓ Northstar.pdf attached</button>}</div>
 if(page===3)return <div><h2>Monthly interest · 5%</h2><label>Full months overdue　{delay}<input style={{width:"100%",accentColor:"#168667"}} type="range" min="0" max="12" value={delay} onChange={e=>set(+e.target.value)}/></label><div className="twin-summary">{[5000,1000].map((v,i)=><div key={i}><small>{i?"Negotiated · 1%":"Original · 5%"}</small><b key={delay}>₹{(delay*v).toLocaleString("en-IN")}</b><div className="ax-delta" key={'bar'+delay} style={{height:8,background:i?"#199c77":"#d66c42",width:delay*v/600+'%'}}/></div>)}</div></div>
 if(page===4)return <div className="mc-library previewLibrary" {...{open:true}}>{["Northstar • Service agreement","Marigold • Lease renewal","Eastgate • Supply agreement"].map((n,i)=><section key={i}><small>PDF / 0{i+1}</small><h3>{n}</h3></section>)}</div>
 return <div><h2 className="adm-banner">Workspace activity</h2><div className="adm-metrics">{["Reviews","Members","Pending","Reports"].map((n,i)=><button key={n} onClick={()=>set(i)}>{n}<b>{[125,36,4,98][i]}</b></button>)}</div>{delay<4&&<p key={delay} className="feedback-success">Selected metric · {["Reviews","Members","Pending","Reports"][delay]}</p>}</div>
}
function Preview(){
 const [intro,start]=useState(0)
 useEffect(()=>{if(!intro)return;const timer=setTimeout(()=>start(0),3200);return ()=>clearTimeout(timer)},[intro])
 const [page,go]=useState(-2),[rev,replay]=useState(0),[q,query]=useState(""),[selected,select]=useState<number[]>([])
 const [notice,tell]=useState("")
 const sample=()=>tell("Sample preview only. Files and account changes are disabled.")
 const pick=(n:number)=>{tell("");go(n);replay(v=>v+1)}
 const links=["Workspace",...pages]
 return <><style>{`
 body{margin:0;color:#153c33;font:16px/1.5 system-ui;background:#f4f8f5;overflow:auto}.hz-sign{min-height:100dvh;text-align:center;display:grid;place-items:center;padding:6vw}.hz-sign h1{font:normal clamp(54px,8vw,148px)/.99 Georgia;letter-spacing:-.06em;margin:28px 0;color:#fffaf1}.hz-sign p{color:#c6e5d9;max-width:460px;margin:24px auto}.hz-sign b{font:30px Georgia}.hz-sign small,.hz-hero small{letter-spacing:2px;text-transform:uppercase;font-size:11px;color:#baf4d5}.hz-sign button,.hz-nav button,.hz-wrap button{font:inherit;cursor:pointer;padding:12px 17px;border-radius:24px;border:1px solid #8eb5a978}.hz-nav{display:flex;gap:4px;overflow:auto;padding:10px 2vw;background:#051b1b;align-items:center}.hz-nav button{background:transparent;border:none;color:#ebfff6;white-space:nowrap;font-size:13px;padding:9px 14px}.hz-nav button.on{background:#a6f3c8;color:#051b1b}.hz-nav button:hover{box-shadow:inset 0 0 0 1px #a6f3c8}.hz-shell{height:100dvh;display:flex;flex-direction:column}.hz-shell>.hz-nav{flex:none}.hz-shell>.mc{height:auto;min-height:0;flex:1}.hz-wrap{max-width:1150px;width:94%;margin:26px auto;overflow:auto}.hz-hero{padding:34px;border-radius:22px}.hz-hero h1{font:clamp(30px,4.2vw,62px) Georgia;color:white;margin:10px 0}.demo{background:white;padding:3vw;border-radius:22px;margin:20px 0;min-height:220px;border:1px solid #dae5df}.demo .mr{max-width:none;margin:0}.demo .reader-tabs{display:flex;flex-wrap:wrap}.demo button{color:#17483a;background:#f4f9f6}.demo .report-head{width:100%;text-align:left}.demo .previewLibrary{display:block;position:static;max-width:none;width:auto;box-shadow:none;border:none;margin:0;padding:0}.previewLibrary section{border-bottom:1px solid #ddd;padding:12px}.demo .adm-metrics{display:flex;gap:10px;flex-wrap:wrap}.demo .adm-metrics button{flex:1;background:#eaf5ee}.adm-metrics b,.twin-summary b{display:block;font-size:32px}.demo .twin-summary{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:24px}.demo .twin-summary>div{padding:14px;background:#eef4f1;border-radius:18px}.demo .mc-chips button{max-width:none}.demo .mc-wait{display:flex;align-items:center}.hz-info{background:#d7ffe9;padding:10px;text-align:center}.hz-nav button:first-child{color:#a6f3c8;font:bold 18px Georgia}@media(max-width:560px){.demo .twin-summary{grid-template-columns:1fr}.hz-hero{padding:22px}.demo .reader-tabs button{font-size:12px;padding:8px}.hz-wrap{margin:12px auto}.hz-nav{flex-wrap:wrap}.hz-nav button{font-size:12px;padding:6px 9px}}
 `}</style>{page===-2?<div className="hz-sign"><div><Wordmark/><h1>Before you sign,<br/><em>see clearly.</em></h1><p>Four agents trace risks back to your agreement and suggest what to change.</p><button className="hz-cta" onClick={()=>{pick(-1);start(Date.now())}}>Preview sign-in　↗</button><br/><br/><small>Horizon · Local preview</small></div></div>:<div className="hz-shell">{intro>0&&<ContourWelcome key={intro}/>}<div className="hz-nav"><button onClick={()=>pick(-2)} aria-label="Axiom home"><Wordmark/></button><button onClick={()=>start(Date.now())}>Replay intro</button>{links.map((n,i)=><button key={n} className={page===i-1?"on":""} onClick={()=>pick(i-1)}>{n}</button>)}</div>{notice&&<div className="hz-info">{notice}</div>}{page===-1?<MemberChat api={async()=>{pick(0);throw Error("Preview")}} email="Sample workspace" demo busy={false} uploading={false} loading={false} failed={false} docs={[{id:1,name:"Northstar.pdf"}]} selected={selected} select={select} history={[]} active="" messages={[]} query={q} setQuery={query} toast="" upload={sample} remove={sample} open={sample} reset={()=>query("")} retry={sample} logout={()=>pick(-2)} send={()=>pick(1)} stop={()=>pick(-1)}/>:<div className="hz-wrap"><div className="hz-hero"><small>Horizon　 /　 Sample workspace</small><h1>{pages[page]}</h1></div><div className="demo"><Demo key={rev} page={page}/></div><button className="hz-cta" onClick={()=>pick(page)}>↻ Replay</button>　Sample data only</div>}</div>}</>
}
createRoot(document.getElementById("root")!).render(<Preview/>)
