import {mkdir,copyFile} from "node:fs/promises";
const dest=process.argv[2]||"dist-device";
await mkdir(dest+"/ocr",{recursive:true});
for(const file of ["tesseract.js/dist/worker.min.js","tesseract.js-core/tesseract-core-lstm.wasm.js","@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"]){
  await copyFile("node_modules/"+file,dest+"/ocr/"+file.split("/").pop());
}
