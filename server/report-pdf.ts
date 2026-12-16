import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";

export type ReviewReport = { title:string; files:string[]; highlights:string[]; sections:string[]; sources:string[] };

export function reportPdf(data:ReviewReport, id:string=randomUUID()):Promise<Buffer> {
  return new Promise((resolve,reject)=>{
    const child=spawn("python",[path.resolve("server/export_pdf.py"),"-","-"],{windowsHide:true,timeout:45000});
    const chunks:Buffer[]=[];
    child.on("error",reject);
    child.stdin.on("error",reject);
    child.stdout.on("data",chunk=>chunks.push(chunk));
    child.stderr.resume();
    child.once("close",code=>{
      const pdf=Buffer.concat(chunks);
      if(code!==0 || pdf.subarray(0,5).toString()!=="%PDF-") return reject(Error("PDF generation failed"));
      resolve(pdf);
    });
    child.stdin.end(JSON.stringify({contract_id:id,member_review:{...data,date:new Date().toISOString()}}));
  });
}
