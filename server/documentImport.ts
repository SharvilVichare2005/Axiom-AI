import {spawn} from "node:child_process";
import {lookup} from "node:dns/promises";
import {request} from "node:https";
import {isIP} from "node:net";
import ipaddr from "ipaddr.js";
import {loadBuffer} from "cheerio";
import pdf from "pdf-parse";

export class ImportError extends Error {}

let activeReaders = 0;
export async function readPdf(bytes:Buffer) {
  if (activeReaders>=2) throw new ImportError("Two PDFs are being processed. Please retry shortly.");
  activeReaders++;
  try {
    return await new Promise<{text:string;scanned:number}>((resolve,reject)=>{
      const child=spawn("python",["server/read_pdf.py"],{windowsHide:true,timeout:120000});
      const output:Buffer[]=[];
      child.stdout.on("data",chunk=>output.push(chunk));
      child.stderr.resume();
      child.on("error",reject);
      child.stdin.on("error",()=>{}); // Exit status handles workers that stop reading early.
      child.once("close",code=>{
        if(code===2) return reject(Error("Encrypted PDF"));
        if(code===3) return reject(new ImportError("Split large scans into files of up to 30 standard pages."));
        if(code===4) return reject(new ImportError("Extracted text exceeds 2 million characters."));
        if(code!==0) return reject(Error("PDF reader unavailable"));
        try { resolve(JSON.parse(Buffer.concat(output).toString())); }
        catch(error) { reject(error); }
      });
      child.stdin.end(bytes);
    });
  } catch(error) {
    if(error instanceof ImportError) throw error;
    const fallback=await pdf(Uint8Array.from(bytes) as Buffer);
    if(!fallback.text.trim()) throw new ImportError("OCR failed. Check that Python, PyMuPDF and English OCR data are installed.");
    return {text:fallback.text,scanned:0};
  } finally {
    activeReaders--;
  }
}

async function download(url:URL,limit:number,signal:AbortSignal) {
  if(url.protocol!=="https:" || url.port || url.username || url.password || isIP(url.hostname) || url.hostname.startsWith("["))
    throw new ImportError("Use a public HTTPS website address without credentials or custom ports.");
  // Pin the connection to a validated public address on every redirect.
  const addresses=await lookup(url.hostname,{family:4,all:true});
  if(!addresses.length || addresses.some(a=>ipaddr.parse(a.address).range()!=="unicast"))
    throw new ImportError("Only public websites can be imported.");
  const response=await new Promise<import("node:http").IncomingMessage>((resolve,reject)=>{
    const req=request({hostname:addresses[0].address,servername:url.hostname,agent:false,
      path:url.pathname+url.search,signal,headers:{Host:url.hostname,"User-Agent":"AxiomAgreementReader/1.0",
      Accept:"text/html, application/pdf, text/plain, application/vnd.openxmlformats-officedocument.wordprocessingml.document"}},
      resolve);
    req.once("error",reject);
    req.end();
  });
  try {
    if([301,302,303,307,308].includes(response.statusCode!) && response.headers.location)
      return {redirect:new URL(response.headers.location,url)};
    if(response.statusCode!==200) throw new ImportError("The website refused access. Download the agreement or paste its text.");
    const chunks:Buffer[]=[];
    let total=0;
    for await(const chunk of response) {
      total+=chunk.length;
      if(total>limit) throw new ImportError("This page exceeds the document upload limit.");
      chunks.push(chunk);
    }
    return {bytes:Buffer.concat(chunks),type:response.headers["content-type"]?.split(";")[0].toLowerCase()};
  } finally {
    response.destroy();
  }
}

export async function websiteDocument(address:string,limit:number) {
  try {
    if(address.length>4096) throw new ImportError("The website address is too long.");
    let url=new URL(address);
    const signal=AbortSignal.timeout(25000);
    for(let hop=0;hop<=4;hop++) {
      const result=await download(url,limit,signal);
      if(result.redirect) {url=result.redirect;continue;}
      let buffer=result.bytes!;
      let ext="txt";
      if(result.type==="application/pdf" || buffer.subarray(0,5).toString()==="%PDF-") ext="pdf";
      else if(result.type==="application/vnd.openxmlformats-officedocument.wordprocessingml.document") ext="docx";
      else if(result.type==="text/html") {
        if(buffer.length>4000000) throw new ImportError("Page too large. Paste the relevant agreement text.");
        const $=loadBuffer(buffer);
        $("script,style,nav,footer,form,iframe,aside,noscript,svg,[hidden],[aria-hidden=true]").remove();
        const content=[".license-content",".entry-content","article","main","body"]
          .map(selector=>$(selector).first()).find(node=>node.text().trim().length>=80) ?? $("body");
        content.find("p,li,h1,h2,h3,h4,br,tr,div").after("\n");
        const text=content.text().replace(/[ \t]+/g," ").replace(/\n\s+/g,"\n").trim();
        if(text.length<80) throw new ImportError("No readable agreement found. Paste the page text or upload the file.");
        const title=$("h1").first().text().trim();
        buffer=Buffer.from(title && !text.includes(title) ? title+"\n"+text : text);
      } else if(!["text/plain","text/markdown"].includes(result.type??""))
        throw new ImportError("Use an HTML page, PDF, DOCX or plain text link.");
      return {buffer,size:buffer.length,originalname:url.hostname+"."+ext};
    }
    throw new ImportError("Too many redirects. Use the final agreement URL.");
  } catch(error) {
    if(error instanceof ImportError) throw error;
    throw new ImportError("Could not load the public HTTPS page. Check the link or paste the agreement.");
  }
}
