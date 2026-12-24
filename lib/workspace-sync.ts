import { readWorkspace, replaceWorkspace, storeRead, storeWrite, validWorkspace, type Workspace } from "./workspace-store";

type Envelope={version:1;salt:string;iv:string;data:string};
type Config={repo:string;token:string;key:CryptoKey;salt:string;sha?:string;hash?:string};
export type SyncStatus="off"|"ready"|"syncing"|"conflict"|"error";
const file="modellbau-schmiede.enc.json";
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function base64(b:Uint8Array) {
  let s="";for(let i=0;i<b.length;i+=8192) s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);
}
async function derive(pass:string,salt:string) {
  const raw=await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt:bytes(salt),iterations:600000,hash:"SHA-256"},raw,
    {name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function hash(w:Workspace) {
  return base64(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(w)))));
}
async function encrypt(w:Workspace,c:Config):Promise<Envelope> {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:"AES-GCM",iv},c.key,new TextEncoder().encode(JSON.stringify(w)));
  return {version:1,salt:c.salt,iv:base64(iv),data:base64(new Uint8Array(data))};
}
async function decrypt(e:Envelope,c:Config):Promise<Workspace> {
  if(e.version!==1 || e.salt!==c.salt) throw new Error("Unbekanntes Verschlüsselungsformat oder anderer Schlüssel.");
  try {
    const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(e.iv)},c.key,bytes(e.data));
    const w:unknown=JSON.parse(new TextDecoder().decode(data));
    if(!validWorkspace(w)) throw new Error();
    return w;
  } catch {throw new Error("Entschlüsselung fehlgeschlagen. Passphrase und Sicherungsdatei prüfen.");}
}
async function api(c:Pick<Config,"token">,path:string,init:RequestInit={}) {
  return fetch("https://api.github.com"+path,{...init,cache:"no-store",headers:{
    Accept:"application/vnd.github+json",Authorization:"Bearer "+c.token,"X-GitHub-Api-Version":"2022-11-28",
    ...init.headers
  }});
}
async function remote(c:Config):Promise<{sha:string;envelope:Envelope}|null> {
  const path="/repos/"+c.repo+"/contents/"+file;
  const r=await api(c,path);
  if(r.status===404) return null;
  if(!r.ok) throw new Error("GitHub konnte nicht gelesen werden ("+r.status+").");
  const meta=await r.json() as {sha:string;content:string;encoding:string};
  let content:string;
  if(meta.encoding==="base64" && meta.content) content=new TextDecoder().decode(bytes(meta.content.replace(/\s/g,"")));
  else {
    const raw=await api(c,path,{headers:{Accept:"application/vnd.github.raw+json"}});
    if(!raw.ok) throw new Error("Sicherungsdatei konnte nicht gelesen werden.");
    content=await raw.text();
  }
  return {sha:meta.sha,envelope:JSON.parse(content) as Envelope};
}
export async function syncConfig() {return storeRead<Config>("sync");}
export async function configureSync(repo:string,token:string,pass:string) {
  repo=repo.trim().replace(/^https:\/\/github\.com\//,"").replace(/\.git$/,"").replace(/\/$/,"");
  if(!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repo) || !token.trim() || pass.length<12)
    throw new Error("Bitte Repository, Zugriffsschlüssel und eine Passphrase mit mindestens 12 Zeichen eingeben.");
  token=token.trim();
  const check=await api({token},"/repos/"+repo);
  if(!check.ok) throw new Error("Repository nicht erreichbar. Zugriffsschlüssel prüfen.");
  const meta=await check.json() as {private:boolean;permissions?:{push?:boolean}};
  if(!meta.private) throw new Error("Für den Datenabgleich ist ein privates Repository erforderlich.");
  if(meta.permissions?.push===false) throw new Error("Der Zugriffsschlüssel benötigt Schreibzugriff.");
  const probe={repo,token} as Config;
  const existing=await remote(probe);
  const salt=existing?.envelope.salt || base64(crypto.getRandomValues(new Uint8Array(16)));
  const c:Config={repo,token,salt,key:await derive(pass,salt)};
  if(existing) await decrypt(existing.envelope,c);
  await storeWrite("sync",c);
}
export async function disconnectSync() {
  const db=await import("./workspace-store").then(m=>m.openStore());
  await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction("data","readwrite");tx.objectStore("data").delete("sync");
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);
  });
}
async function push(c:Config,w:Workspace,sha?:string) {
  const envelope=await encrypt(w,c);
  const content=base64(new TextEncoder().encode(JSON.stringify(envelope)));
  const r=await api(c,"/repos/"+c.repo+"/contents/"+file,{method:"PUT",
    body:JSON.stringify({message:"Werkstatt synchronisieren",content,...(sha ? {sha} : {})})});
  if(r.status===409 || r.status===422) return "conflict" as const;
  if(!r.ok) throw new Error("GitHub konnte nicht gespeichert werden ("+r.status+").");
  const result=await r.json() as {content:{sha:string}};
  c.sha=result.content.sha;c.hash=await hash(w);await storeWrite("sync",c);return "ready" as const;
}
async function runSync(choice?:"local"|"remote"):Promise<SyncStatus> {
  const c=await syncConfig();if(!c) return "off";
  const visibility=await api(c,"/repos/"+c.repo);
  if(!visibility.ok || !(await visibility.json() as {private:boolean}).private)
    throw new Error("Das Daten-Repository muss privat und erreichbar sein.");
  const w=await readWorkspace(), localHash=await hash(w), r=await remote(c);
  if(!r && c.sha) return choice==="local" ? push(c,w) : "conflict";
  if(r && r.sha!==c.sha) {
    if(!choice && (!c.hash || localHash!==c.hash)) return "conflict";
    if(choice==="local") return push(c,w,r.sha);
    const incoming=await decrypt(r.envelope,c);
    // Keep a recovery copy before replacing local data.
    await storeWrite("recovery",w);
    await replaceWorkspace(incoming);
    c.sha=r.sha;c.hash=await hash(incoming);await storeWrite("sync",c);return "ready";
  }
  if(choice==="remote" && r) return "ready";
  if(!r || localHash!==c.hash) return push(c,w,r?.sha);
  return "ready";
}
let running:Promise<SyncStatus>|undefined;
export function synchronize(choice?:"local"|"remote"):Promise<SyncStatus> {
  if(running) return running;
  const task=()=>runSync(choice);
  const pending:Promise<SyncStatus>=navigator.locks ? navigator.locks.request("modellbau-sync",task).then(value=>value) : task();
  running=pending.finally(()=>{running=undefined;});
  return running;
}
export const recoveryWorkspace=()=>storeRead<Workspace>("recovery");
