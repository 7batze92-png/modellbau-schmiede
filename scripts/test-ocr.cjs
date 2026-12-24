const { createWorker } = require("tesseract.js");
(async () => {
  const worker=await createWorker("deu+eng",1,{langPath:require("node:path").resolve("public/ocr"),cacheMethod:"none"});
  try {
    const result=await worker.recognize("public/kit-images/mustang.jpg");
    console.log("OCR:",result.data.text.slice(0,800));
    const {suggestKit}=await import("../lib/recognition.ts");
    console.log("Suggestion:",suggestKit(result.data.text,[{name:"Ford Mustang GT4",manufacturer:"Tamiya",number:"24354",scale:"1:24"}]));
  } finally { await worker.terminate(); }
})().catch(e=>{console.error(e);process.exitCode=1});

