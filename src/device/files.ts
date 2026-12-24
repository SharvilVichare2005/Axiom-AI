export type Doc={id:number;name:string;text:string;source?:string};
export async function extractFile(file:File,status:(s:string)=>void){
  if(file.size>20*1024**2)throw Error("File exceeds 20 MB.");
  if(/\.docx$/i.test(file.name)){
    const mammoth=await import("mammoth/mammoth.browser");
    return (await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value;
  }
  if(/\.(txt|md)$/i.test(file.name))return file.text();
  if(!/\.pdf$/i.test(file.name))throw Error("Choose a PDF, DOCX, TXT or Markdown document.");
  const pdfjs=await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc=(await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const pdf=await pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
  let ocr:import("tesseract.js").Worker|undefined;
  const pages:string[]=[];
  try{
    if(pdf.numPages>100)throw Error("Split this PDF into files of 100 pages or fewer.");
    for(let i=1;i<=pdf.numPages;i++){
      const page=await pdf.getPage(i);
      let text=(await page.getTextContent()).items.map(t=>"str" in t?t.str+(t.hasEOL?"\n":" "):"").join("");
      if(text.trim().length<80){
        status("English OCR · Page "+i+" of "+pdf.numPages);
        const {createWorker}=await import("tesseract.js");
        const root=new URL("./ocr/",location.href).href;
        ocr??=await createWorker("eng",1,{workerPath:root+"worker.min.js",corePath:root+"tesseract-core-lstm.wasm.js",langPath:root});
        const base=page.getViewport({scale:1});
        const viewport=page.getViewport({scale:Math.min(2.5,2400/Math.max(base.width,base.height))});
        const canvas=document.createElement("canvas");
        canvas.width=viewport.width;canvas.height=viewport.height;
        await page.render({canvas,viewport}).promise;
        const scanned=(await ocr.recognize(canvas)).data.text;
        if(scanned.trim().length>text.trim().length)text=scanned;
        canvas.width=canvas.height=0;
      }
      pages.push(text);page.cleanup();
    }
    return pages.join("\n\n");
  }finally{await ocr?.terminate();await pdf.destroy()}
}
