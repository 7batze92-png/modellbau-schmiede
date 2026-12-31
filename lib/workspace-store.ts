import { shelfGroups, isShelfGroup, type RecordItem, type Shelf } from "./workshop";
import { type AtelierEntry, linkedCategory } from "./atelier";
import type { KitReference } from "./kit-reference";

declare const __STATIC_WORKSHOP__: boolean;
export const isStaticWorkshop = typeof __STATIC_WORKSHOP__ !== "undefined" && __STATIC_WORKSHOP__;
export const assetUrl = (path:string) => isStaticWorkshop && path.startsWith("/")
  ? new URL("." + path, document.baseURI).href : path;

export type Workspace = { format: 1; records: RecordItem[]; entries: AtelierEntry[]; scanReferences?: KitReference[] };
const initial = ():Workspace => ({format:1,records:shelfGroups.flatMap(g=>[
  {kind:"shelf" as const,id:g.id,name:g.name,version:1},
  {kind:"shelf" as const,id:g.id+"-fach-1",name:"Fach 1",parentId:g.id,version:1}
]),entries:[]});
let database:Promise<IDBDatabase> | undefined;
export function openStore():Promise<IDBDatabase> {
  if (!database) database=new Promise((resolve,reject)=>{
    const r=indexedDB.open("modellbau-schmiede",1);
    r.onupgradeneeded=()=>r.result.createObjectStore("data");
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
  });
  return database;
}
export async function storeRead<T>(key:string):Promise<T|undefined> {
  const db=await openStore();
  return new Promise((resolve,reject)=>{
    const r=db.transaction("data","readonly").objectStore("data").get(key);
    r.onsuccess=()=>resolve(r.result as T|undefined);r.onerror=()=>reject(r.error);
  });
}
export async function storeWrite(key:string,value:unknown):Promise<void> {
  const db=await openStore();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("data","readwrite");tx.objectStore("data").put(value,key);
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
}
export async function updateWorkspace<T>(fn:(w:Workspace)=>T):Promise<T> {
  const db=await openStore();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("data","readwrite"), store=tx.objectStore("data"), r=store.get("workspace");
    let result:T;
    r.onsuccess=()=>{
      try {const w:Workspace=r.result || initial();result=fn(w);store.put(w,"workspace");}
      catch(e){reject(e);tx.abort();}
    };
    tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
}
export const readWorkspace=()=>updateWorkspace(w=>structuredClone(w));
export function validWorkspace(value:unknown):value is Workspace {
  if (!value || typeof value!=="object") return false;
  const w=value as Workspace;
  if(w.format!==1 || !Array.isArray(w.records) || !Array.isArray(w.entries) ||
    w.records.length>10000 || w.entries.length>20000) return false;
  if(w.scanReferences !== undefined && (!Array.isArray(w.scanReferences) || w.scanReferences.length>20000 ||
    !w.scanReferences.every(r=>r && typeof r.id==="string" && typeof r.name==="string" &&
      typeof r.manufacturer==="string" && typeof r.number==="string" && typeof r.scale==="string" &&
      (r.jan===undefined || typeof r.jan==="string")))) return false;
  const ids=new Set<string>();
  return [...w.records,...w.entries].every(r=>{
    if(!r || typeof r.id!=="string" || !r.id || ids.has(r.id) || typeof r.name!=="string" ||
      !Number.isInteger(r.version) || r.version<1 || !["kit","shelf","entry"].includes(r.kind)) return false;
    ids.add(r.id);return true;
  }) && w.records.every(r=>r.kind==="kit" || r.kind==="shelf") && w.entries.every(r=>r.kind==="entry");
}
export async function replaceWorkspace(w:Workspace) {
  if(!validWorkspace(w)) throw new Error("Die Sicherungsdatei hat ein ungültiges Format.");
  await updateWorkspace(current=>{current.records=w.records;current.entries=w.entries;current.scanReferences=w.scanReferences || [];});
  window.dispatchEvent(new Event("workshop-updated"));
}
const json=(body:unknown,status=200)=>Response.json(body,{status});
export async function workshopFetch(input:string, init?:RequestInit):Promise<Response> {
  if(!isStaticWorkshop) return fetch(input,init);
  const url=new URL(input,"https://local.invalid"), method=init?.method || "GET";
  const body=init?.body ? JSON.parse(String(init.body)) : undefined;
  try {
    const response=await updateWorkspace(w=>{
      const entries=url.pathname==="/api/workshop/entries";
      if(!entries && url.pathname!=="/api/workshop") return json({error:"Unbekannter Bereich."},404);
      if(method==="GET") {
        if(!entries) return json({records:w.records});
        const category=url.searchParams.get("category");
        return json({entries:w.entries.filter(e=>!category || e.category===category || (category==="paintPlan" && e.category==="paint"))});
      }
      if(method==="DELETE" && !entries && url.searchParams.get("keepTwo")==="1") {
        const ids=body?.keepIds;
        if(!Array.isArray(ids) || ids.length!==2 || ids[0]===ids[1] ||
          ids.some(id=>!w.records.some(r=>r.kind==="kit" && r.id===id))) return json({error:"Bitte zwei Bausätze auswählen."},400);
        const before=w.records.length;
        w.records=w.records.filter(r=>r.kind!=="kit" || ids.includes(r.id));
        return json({ok:true,deleted:before-w.records.length});
      }
      const list=entries ? w.entries : w.records;
      if(method==="DELETE") {
        const id=url.searchParams.get("id"), version=Number(url.searchParams.get("version"));
        const i=list.findIndex(r=>r.id===id && r.version===version);
        if(i<0) return json({error:"Eintrag wurde inzwischen geändert. Bitte neu laden."},409);
        if(id && isShelfGroup(id)) return json({error:"Regalgruppe kann nicht gelöscht werden."},400);
        if(!entries && list[i].kind==="shelf" && w.records.some(r=>r.kind==="kit" && r.shelfId===id)) return json({error:"Dieser Regalplatz enthält noch Bausätze."},409);
        if(entries && w.entries.some(e=>e.category==="paintPlan" && (e.paintId===id || e.vehicleDesign?.regions.some(r=>r.paintId===id))))
          return json({error:"Diese Farbe wird im Lackierplan verwendet."},409);
        list.splice(i,1);return json({ok:true});
      }
      if(method!=="POST" && method!=="PUT") return json({error:"Unbekannte Aktion."},405);
      const raw=method==="PUT" ? (entries ? body?.entry : body?.record) : body;
      if(!raw || typeof raw.name!=="string" || !raw.name.trim() ||
        (entries ? raw.kind!=="entry" : !["kit","shelf"].includes(raw.kind))) return json({error:"Bitte Angaben prüfen."},400);
      if(!entries && raw.kind==="shelf" && !isShelfGroup(raw.parentId)) return json({error:"Bitte ein Regal wählen."},400);
      if(!entries && raw.kind==="kit" && raw.shelfId && !w.records.some(r=>r.kind==="shelf" && r.id===raw.shelfId))
        return json({error:"Regalplatz nicht gefunden."},400);
      if(entries && linkedCategory(raw.category) && !w.records.some(r=>r.kind==="kit" && r.id===raw.kitId))
        return json({error:"Bausatz nicht gefunden."},400);
      if(entries && raw.category==="paintPlan" && raw.paintId && !w.entries.some(e=>e.id===raw.paintId && e.category==="paint"))
        return json({error:"Farbe nicht gefunden."},400);
      const id=method==="PUT" ? body?.id : crypto.randomUUID();
      const index=list.findIndex(r=>r.id===id && r.version===body?.version && r.kind===raw.kind);
      if(method==="PUT" && (index<0 || isShelfGroup(id))) return json({error:"Eintrag wurde inzwischen geändert. Bitte neu laden."},409);
      const saved={...raw,id,version:method==="PUT" ? body.version+1 : 1};
      if(entries) {
        if(method==="PUT") w.entries[index]=saved; else w.entries.unshift(saved);
      } else {
        if(method==="PUT") w.records[index]=saved; else w.records.unshift(saved);
      }
      return json(entries ? {entry:saved} : {record:saved},method==="POST" ? 201 : 200);
    });
    if(response.ok && method!=="GET") window.dispatchEvent(new Event("workshop-changed"));
    return response;
  } catch {return json({error:"Lokaler Speicher konnte nicht verwendet werden."},500);}
}

export async function exportWorkspace():Promise<Workspace> {
  if(isStaticWorkshop) return readWorkspace();
  const [a,b]=await Promise.all([fetch("/api/workshop"),fetch("/api/workshop/entries")]);
  if(!a.ok || !b.ok) throw new Error("Werkstatt konnte nicht geladen werden.");
  const records=await a.json() as {records:RecordItem[]};
  const entries=await b.json() as {entries:AtelierEntry[]};
  const w:Workspace={format:1,records:records.records,entries:entries.entries};
  for(const record of w.records) {
    if(record.kind!=="kit") continue;
    for(const accessory of record.accessories || []) {
      if(!accessory.image?.startsWith("/api/workshop/assets/")) continue;
      const response=await fetch(accessory.image);
      if(!response.ok) throw new Error("Ein Zubehörbild konnte nicht exportiert werden.");
      const blob=await response.blob();
      accessory.image=await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
      });
    }
  }
  return w;
}
export function downloadBackup(w:Workspace) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(w)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download="modellbau-schmiede-"+new Date().toISOString().slice(0,10)+".json";
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
