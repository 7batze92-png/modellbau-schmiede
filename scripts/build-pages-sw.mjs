import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { createHash } from "node:crypto";
const root=process.cwd()+"/dist-pages";
async function walk(dir) {
  const result=[];
  for(const entry of await readdir(dir,{withFileTypes:true})) {
    const path=join(dir,entry.name);
    if(entry.isDirectory()) result.push(...await walk(path));else result.push(path);
  }
  return result;
}
const files=(await walk(root)).filter(p=>!p.includes(sep+"ocr"+sep) && !p.endsWith(sep+"sw.js")).sort();
const digest=createHash("sha256");
for(const file of files) {digest.update(relative(root,file));digest.update(await readFile(file));}
const version=digest.digest("hex").slice(0,16);
const paths=files.map(p=>"./"+relative(root,p).split(sep).join("/"));
await writeFile(join(root,"sw.js"),`
const CACHE = "modellbau-${version}";
const ROOT = self.registration.scope;
const FILES = ${JSON.stringify(paths)};
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("modellbau-") && k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=="GET" || url.origin!==self.location.origin || !url.href.startsWith(ROOT)) return;
  if(event.request.mode==="navigate") {
    event.respondWith(fetch(event.request).catch(()=>caches.open(CACHE).then(c=>c.match(new URL("./index.html",ROOT)))));
    return;
  }
  event.respondWith(caches.open(CACHE).then(async cache=>{
    const hit=await cache.match(event.request,{ignoreSearch:true});if(hit) return hit;
    const response=await fetch(event.request);
    if(response.ok) await cache.put(event.request,response.clone());
    return response;
  }));
});
`);
console.log("PWA cache:",version,paths.length,"files");
