export async function sendReport(stages:readonly string[],parts:string[],sources:string[],action:string,recipient:string){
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
 if(action==="Save PDF"){doc.save("Axiom-review.pdf");return}
 if(action==="Email client"){
 const base=doc.output("datauristring").split(",")[1].match(/.{1,76}/g)!.join("\r\n")
 const draft=["X-Unsent: 1","To: "+recipient,"Subject: Contract review for your consideration","MIME-Version: 1.0",'Content-Type: multipart/mixed; boundary="axiomReport"',"","--axiomReport","Content-Type: text/plain; charset=utf-8","","Please review the attached analysis alongside the original agreement. The suggested changes are for discussion.","","--axiomReport","Content-Type: application/pdf",'Content-Disposition: attachment; filename="Axiom-review.pdf"',"Content-Transfer-Encoding: base64","",base,"--axiomReport--",""].join("\r\n")
 const a=document.createElement("a")
 a.href=URL.createObjectURL(new Blob([draft],{type:"message/rfc822"}));a.download="Axiom-client-draft.eml";a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 alert("Open the downloaded email draft in a compatible mail app, check the recipient and attachment, then send. For webmail, use Save PDF and attach it manually.")
 return
 }
 const r=await fetch("/api/report",{method:"POST",headers:{"content-type":"application/pdf"},body:doc.output("blob")})
 if(!r.ok)throw Error("Email failed")
 alert("Report submitted to Gmail.")
}
