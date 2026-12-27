export async function sendReport(stages:readonly string[],parts:string[],sources:string[],action:string,recipient:string,message="",sender=recipient,documentName=""){
 const {jsPDF}=await import("jspdf")
 const doc=new jsPDF({compress:true})
 const clean=(s:string)=>s.replace(/\*\*|^#+ /gm,"").replace(/\u20b9/g,"INR ").replace(/\s+/g," ").trim()
 const blocks=(text="")=>text.split(/^### /m).slice(1).map(s=>{
   const [name,...body]=s.split(/\r?\n/)
   const id=name.match(/^R\d+\b/)?.[0]||name.trim()
   const content=clean(body.filter(l=>!l.startsWith(">")).join(" "))
   return {id,content,ref:s.match(/\[(\d+)\]\s*$/)?.[1],level:content.match(/^(critical|high|medium|moderate|low)\b|\b(critical|high|medium|moderate|low)\s+(?:severity|risk)\b|\bseverity\s*[:=-]\s*(critical|high|medium|moderate|low)\b/i)?.[0].toLowerCase()||""}
 })
 const fixes=blocks(parts[3])
 const rows=blocks(parts[2]).filter(r=>r.content).map(r=>({...r,rank:/critical|high/.test(r.level)?0:/moderate|medium/.test(r.level)?1:/low/.test(r.level)?2:3,fix:fixes.find(f=>f.id===r.id)?.content})).sort((a,b)=>a.rank-b.rank)
 const colors=["#bc3946","#a05e09","#13755f","#526782"],labels=["High / critical","Medium","Low","Unrated"]
 const stamp=new Date().toISOString().slice(0,16).replace("T"," ")+" UTC"
 const pages=Math.max(1,Math.min(5,Math.ceil(rows.length/2)))
 const text=(v:string,x:number,y:number,size=10,col="#16374a",bold=false)=>{
   doc.setFont("helvetica",bold?"bold":"normal").setFontSize(size).setTextColor(col).text(v,x,y)
 }
 function fit(v:string,x:number,y:number,w:number,n:number){
   doc.setFont("helvetica","normal").setFontSize(10)
   const lines:string[]=doc.splitTextToSize(v,w)
   if(lines.length>n)lines[n-1]=lines[n-1].slice(0,-5)+"..."
   lines.slice(0,n).forEach((l,i)=>text(l,x,y+i*4.5))
 }
 for(let page=0;page<pages;page++){
   if(page)doc.addPage()
   doc.setFillColor("#103e36").rect(0,0,210,35,"F")
   text("AXIOM AI    /    CONTRACT REVIEW",14,11,10,"#96e9ce",true)
   text(stamp,147,11,9,"#ffffff")
   text("Risk & action brief",14,23,21,"#ffffff",true)
   const title=clean(documentName||(action==="archive"?recipient:"Contract review"))
   text(title.length>86?title.slice(0,83)+"...":title,14,31,9,"#d2f5ea")
   const receiver=action==="archive"?sender:recipient
   ;[sender,receiver].forEach((v,i)=>{
     const x=14+i*94
     text((i?"TO    /    ":"FROM    /    ")+clean(v.split("@")[0]).slice(0,30),x,43,10,"#126350",true)
     fit(v,x,49,87,2)
   })
   text("Severity breakdown   /   "+rows.length+" findings",14,64,12,"#123c37",true)
   labels.forEach((l,i)=>{
     const x=14+i*46, pct=rows.length?100*rows.filter(r=>r.rank===i).length/rows.length:0
     text(l+"   "+Math.round(pct)+"%",x,72,9,colors[i],true)
     doc.setFillColor("#edf2f5").rect(x,75,41,3,"F")
     if(pct)doc.setFillColor(colors[i]).rect(x,75,41*pct/100,3,"F")
   })
   text("Share of findings by severity, not the probability of loss.",14,85,9,"#536675")
   if(!rows.length)fit("No structured risks available. Review the original agreement manually before deciding.",14,105,175,4)
   rows.slice(page*2,page*2+2).forEach((r,i)=>{
     const y=92+i*90,c=colors[r.rank]
     doc.setFillColor("#f5f8fa").roundedRect(14,y,182,86,3,3,"F")
     doc.setFillColor(c).rect(14,y+3,1.4,80,"F")
     text(r.id.slice(0,44)+"    /    "+labels[r.rank]+(r.ref?"    /    Source "+r.ref:""),20,y+9,11,c,true)
     fit(r.content,20,y+17,168,6)
     text("PROPOSED ACTION",20,y+48,9,"#10634d",true)
     fit(r.fix||"No verified proposal. Ask the reviewer to confirm the clause, responsible party and deadline before signing.",20,y+55,168,6)
   })
   text("Showing "+Math.min(rows.length,10)+" of "+rows.length+" risks. Check full wording and omitted items in the original review.",14,280,9)
   text("CONFIDENTIAL    /    "+(page+1)+" OF "+pages,14,289,9,"#126350",true)
 }
 if(action==="archive"){
 const saved=await fetch("/api/archive",{method:"POST",headers:{"content-type":"application/pdf","X-Title":encodeURIComponent(recipient)},body:doc.output("blob")})
 if(!saved.ok)throw Error("Archive failed")
 return
 }
 if(action==="Save PDF"){doc.save("Axiom-review.pdf");return}
 const headers=new Headers({"content-type":"application/pdf"})
 if(action==="Email client"){
   headers.set("X-Client-Email",recipient)
   headers.set("X-Client-Message",btoa(String.fromCharCode(...new TextEncoder().encode(message))))
 }
 const r=await fetch("/api/report",{method:"POST",headers,body:doc.output("blob")})
 if(!r.ok)throw Error(r.status===429?"Hourly sending limit reached. Try later.":r.status===401?"Sign in again.":"Check the address and PDF size (1.5 MB maximum), then retry.")
 if(action!=="Email client")alert("Report submitted to Gmail.")
}
