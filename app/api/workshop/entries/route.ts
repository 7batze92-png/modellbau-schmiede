import { getChatGPTUser } from "@/app/chatgpt-auth";
import { env } from "cloudflare:workers";
import { entryCategories, paintFinishes, entryStatuses, linkedCategory, type AtelierEntry, type EntryCategory } from "@/lib/atelier";
import { euroCents } from "@/lib/planning";

export const dynamic = "force-dynamic";
const reply = (data:unknown,status=200) => Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
async function context() {
  const user = await getChatGPTUser();
  return user && env.DB ? {owner:user.userId,db:env.DB} : null;
}
function validate(raw:unknown): Omit<AtelierEntry,"id"|"version"> | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string,unknown>;
  const str = (v:unknown,n:number) => typeof v === "string" ? v.trim().slice(0,n) : "";
  const category = r.category as EntryCategory;
  const name = str(r.name,150);
  if (!entryCategories.includes(category) || !name) return null;
  const status = str(r.status,30);
  if (entryStatuses[category] && !entryStatuses[category]!.includes(status)) return null;
  const kitId = str(r.kitId,80);
  if (linkedCategory(category) && !kitId) return null;
  const date = str(r.date,10);
  if (category === "diary" && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0,10) !== date)) return null;
  const quantity = r.quantity === undefined || r.quantity === "" ? 0 : Number(r.quantity);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 9999) return null;
  const cost = str(r.cost,30);
  if (cost && (euroCents(cost) === null || euroCents(cost)! > 100000000)) return null;
  const color = str(r.color,7);
  if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) return null;
  const finish = str(r.finish,30);
  if (finish && !paintFinishes.includes(finish as never)) return null;
  const image = (v:unknown) => typeof v === "string" ? v : "";
  const images = [image(r.image),image(r.beforeImage),image(r.afterImage)];
  if (images.some(v => v && (v.length > 390000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)))) return null;
  let url = "";
  if (str(r.url,500)) {
    try {const u = new URL(str(r.url,500)); if (!["https:","http:"].includes(u.protocol)) return null; url=u.href;} catch {return null;}
  }
  return {kind:"entry",category,name,kitId,maker:str(r.maker,100),series:str(r.series,40),code:str(r.code,80),color,finish,quantity,
    location:str(r.location,100),status,cost,url,notes:str(r.notes,5000),date,paintId:str(r.paintId,80),
    surface:str(r.surface,150),method:str(r.method,80),scale:str(r.scale,30),image:images[0],beforeImage:images[1],afterImage:images[2]};
}
async function validLinks(db:D1Database,owner:string,data:Omit<AtelierEntry,"id"|"version">) {
  if (linkedCategory(data.category) && !await db.prepare("SELECT id FROM records WHERE owner=? AND id=? AND kind='kit'")
    .bind(owner,data.kitId!).first()) return false;
  if (data.category === "paintPlan" && data.paintId && !await db.prepare("SELECT id FROM records WHERE owner=? AND id=? AND kind='entry' AND json_extract(data,'$.category')='paint'")
    .bind(owner,data.paintId).first()) return false;
  return true;
}
export async function GET(req:Request) {
  const ctx=await context(); if (!ctx) return reply({error:"Bitte anmelden."},401);
  const category=new URL(req.url).searchParams.get("category");
  if (category && !entryCategories.includes(category as EntryCategory)) return reply({error:"Ungültiger Bereich."},400);
  const query=category
    ? ctx.db.prepare("SELECT id,data,version FROM records WHERE owner=? AND kind='entry' AND (json_extract(data,'$.category')=? OR (?='paintPlan' AND json_extract(data,'$.category')='paint')) ORDER BY rowid DESC").bind(ctx.owner,category,category)
    : ctx.db.prepare("SELECT id,data,version FROM records WHERE owner=? AND kind='entry' ORDER BY rowid DESC").bind(ctx.owner);
  const rows=await query.all<{id:string;data:string;version:number}>();
  return reply({entries:rows.results.map(r=>({...JSON.parse(r.data),id:r.id,version:r.version,kind:"entry"}))});
}
export async function POST(req:Request) {
  const ctx=await context(); if (!ctx) return reply({error:"Bitte anmelden."},401);
  let raw:unknown; try {raw=await req.json();} catch {return reply({error:"Ungültige Eingabe."},400);}
  const data=validate(raw);
  if (!data || !await validLinks(ctx.db,ctx.owner,data)) return reply({error:"Bitte Angaben und Bausatzauswahl prüfen."},400);
  const id=crypto.randomUUID();
  await ctx.db.prepare("INSERT INTO records (owner,id,kind,data,version) VALUES (?,?,'entry',?,1)")
    .bind(ctx.owner,id,JSON.stringify(data)).run();
  return reply({entry:{...data,id,version:1}},201);
}
export async function PUT(req:Request) {
  const ctx=await context(); if (!ctx) return reply({error:"Bitte anmelden."},401);
  let body:{id?:string;version?:number;entry?:unknown};
  try {body=await req.json();} catch {return reply({error:"Ungültige Eingabe."},400);}
  const data=validate(body.entry);
  if (!body.id || !Number.isInteger(body.version) || !data || !await validLinks(ctx.db,ctx.owner,data))
    return reply({error:"Bitte Angaben und Bausatzauswahl prüfen."},400);
  const result=await ctx.db.prepare("UPDATE records SET data=?,version=version+1 WHERE owner=? AND id=? AND kind='entry' AND version=? AND json_extract(data,'$.category')=?")
    .bind(JSON.stringify(data),ctx.owner,body.id,body.version!,data.category).run();
  if (!result.meta.changes) return reply({error:"Eintrag wurde inzwischen geändert. Bitte neu laden."},409);
  return reply({entry:{...data,id:body.id,version:body.version!+1}});
}
export async function DELETE(req:Request) {
  const ctx=await context(); if (!ctx) return reply({error:"Bitte anmelden."},401);
  const url=new URL(req.url), id=url.searchParams.get("id"), version=Number(url.searchParams.get("version"));
  if (!id || !Number.isInteger(version)) return reply({error:"Ungültiger Eintrag."},400);
  const used=await ctx.db.prepare("SELECT id FROM records WHERE owner=? AND kind='entry' AND json_extract(data,'$.category')='paintPlan' AND json_extract(data,'$.paintId')=? LIMIT 1")
    .bind(ctx.owner,id).first();
  if (used) return reply({error:"Diese Farbe wird noch in einem Lackierplan verwendet."},409);
  const result=await ctx.db.prepare("DELETE FROM records WHERE owner=? AND id=? AND kind='entry' AND version=?")
    .bind(ctx.owner,id,version).run();
  if (!result.meta.changes) return reply({error:"Eintrag wurde inzwischen geändert. Bitte neu laden."},409);
  return reply({ok:true});
}
