import { defineConfig } from "vite";
import {existsSync,createReadStream} from "node:fs";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react(),{name:"local-ocr",configureServer(server){
    const files:Record<string,string>={
      "/ocr/worker.min.js":"tesseract.js/dist/worker.min.js",
      "/ocr/tesseract-core-lstm.wasm.js":"tesseract.js-core/tesseract-core-lstm.wasm.js",
      "/ocr/eng.traineddata.gz":"@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"
    };
    server.middlewares.use((req,res,next)=>{
      const url=req.url||"";
      if(!Object.hasOwn(files,url))return next();
      const file="node_modules/"+files[url];
      if(!existsSync(file))return next();
      res.setHeader("Content-Type",url.endsWith(".js")?"application/javascript":"application/gzip");
      createReadStream(file).pipe(res);
    });
  }}],
  worker:{format:"es"},
  server: {
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/data/**", "**/tmp/**", "**/mail-preview/**"] },
    watch: { ignored: ["**/data/**", "**/mail-preview/**"] },
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
});
