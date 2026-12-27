import {connect} from "cloudflare:sockets"
import {Buffer} from "node:buffer"
export async function mail(env,to,link,pdf,client,invite=false){
 const socket=connect({hostname:"smtp.gmail.com",port:465},{secureTransport:"on"})
 const timeout=setTimeout(()=>socket.close().catch(()=>{}),18000)
 const reader=socket.readable.getReader(),writer=socket.writable.getWriter()
 const encode=s=>Buffer.from(s).toString("base64")
 let pending=""
 async function step(command,status){
 if(command)await writer.write(Buffer.from(command+"\r\n"))
 while(true){
 while(!pending.includes("\r\n")){
 const next=await reader.read()
 if(next.done)throw Error("SMTP disconnected")
 pending+=new TextDecoder().decode(next.value)
 }
 const i=pending.indexOf("\r\n"),line=pending.slice(0,i)
 pending=pending.slice(i+2)
 if(+line.slice(0,3)!==status)throw Error("SMTP "+Number(line.slice(0,3)))
 if(line[3]!=="-")return
 }
 }
 try{
 await step("",220);await step("EHLO axiom.ai",250)
 await step("AUTH LOGIN",334);await step(encode(env.FROM),334);await step(encode(env.PASS),235)
 if(!to)return
 await step("MAIL FROM:<"+env.FROM+">",250);await step("RCPT TO:<"+to+">",250);await step("DATA",354)
 const boundary=crypto.randomUUID(),reset=link?.includes("#reset="),title=reset?"Reset your Axiom password":invite?"Administrator invitation":pdf?"Your contract review":"Verify your email"
 const escape=t=>t.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
 const message=client?'<p>Shared by '+escape(client.sender)+'</p><p style="white-space:pre-wrap">'+escape(client.note)+'</p>':""
 const html='<div style="font:16px Arial;color:#124638;padding:30px;background:#eef7f3"><h2>Axiom AI</h2><h1>'+title+'</h1>' +(reset?'<p>Use this private link once within 20 minutes.</p><a href="'+link+'">Choose a new password</a><p>If you did not request this, ignore this message.</p>':invite?'<p>You are invited to manage Axiom AI users. Accept only if you recognize the project.</p><a href="'+link+'">Accept administrator invitation</a><p>This private link expires in 24 hours and works once. Do not forward it.</p>':pdf?message+'Your PDF is attached. Check all findings against the original agreement.':'<a style="background:#104639;color:white;padding:12px;display:inline-block" href="'+link+'">Verify and open dashboard</a><p>Open within 30 minutes. Another browser will ask for your Axiom password. If you did not register, ignore this email.</p>')+'</div>'
 const wrap=v=>encode(v).match(/.{1,76}/g).join("\r\n")
 const lines=["From: Axiom AI <"+env.FROM+">","To: "+to,"Subject: Axiom AI - "+title,"MIME-Version: 1.0",'Content-Type: multipart/mixed; boundary="'+boundary+'"',"","--"+boundary,"Content-Type: text/html; charset=utf-8","Content-Transfer-Encoding: base64","",wrap(html)]
 if(pdf)lines.push("--"+boundary,"Content-Type: application/pdf",'Content-Disposition: attachment; filename="Axiom-review.pdf"',"Content-Transfer-Encoding: base64","",wrap(pdf))
 await step([...lines,"--"+boundary+"--","."].join("\r\n"),250)
 }finally{clearTimeout(timeout);reader.releaseLock();writer.releaseLock();await socket.close().catch(()=>{})}
}
