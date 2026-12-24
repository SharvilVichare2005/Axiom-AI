export async function sendReport(stages:readonly string[],parts:string[],sources:string[],action:string,recipient:string,message=""){
 const {jsPDF}=await import("jspdf")
 const doc=new jsPDF({compress:true})
 const colors=["#126350","#3159a5","#ab482c","#147460","#435367"]
 let y=0
 ;[...parts,sources.join("\n\n")].forEach((text,i)=>{
 const page=()=>{
 if(y)doc.addPage()
 doc.setFillColor(colors[i]).rect(0,0,210,32,"F")
 doc.setTextColor("#ffffff").setFont("helvetica","bold").setFontSize(10).text("AXIOM AI     /     CONTRACT REVIEW",15,11)
 doc.setFontSize(18).text((i+1)+"   "+(stages[i]||"Source passages"),15,24)
 doc.setFontSize(9).setFont("helvetica","normal").setTextColor("#526173").text("Confidential   /   Verify against the original agreement before acting.",15,288)
 doc.text(String(doc.getNumberOfPages()),190,288)
 y=45
 }
 page()
 for(const raw of text.split("\n")){
 const heading=raw.startsWith("#"),quote=raw.startsWith(">")
 const clean=raw.replace(/\*\*|^#+ |^> /g,"").replace(/\u20b9/g,"INR ").trim()
 if(!clean){y+=2;continue}
 if(heading&&y>255)page()
 const style=()=>doc.setFont("helvetica",heading?"bold":"normal").setFontSize(heading?13:11).setTextColor(heading?colors[i]:quote?"#455c69":"#162f39")
 style()
 for(const line of doc.splitTextToSize(clean,172)){
 if(y>276){page();style()}
 if(quote)doc.setFillColor("#edf4f6").rect(15,y-4.4,180,6,"F")
 doc.text(line,19,y);y+=heading?7:6
 }
 y+=1
 }
 })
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
