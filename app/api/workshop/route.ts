import type { RecordItem } from "@/lib/workshop";
import { statuses, seedKits, seedShelves, shelfGroups, isShelfGroup, accessoryTypes, accessoryStatuses, printStatuses, type Accessory, type BuildStep } from "@/lib/workshop";
import { stepProgress, euroCents } from "@/lib/planning";
import { prepareAssets, cleanAssets } from "@/lib/workshop-assets";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { env } from "cloudflare:workers";

export const dynamic = "force-dynamic";
type Row = { id: string; kind: string; data: string; version: number };
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
async function context() {
  const user = await getChatGPTUser();
  if (!user) return null;
  if (!env.DB) throw new Error("Datenbank nicht verfügbar.");
  return { owner: user.userId, db: env.DB };
}
async function initialize(db: D1Database, owner: string) {
  const exists = await db.prepare("SELECT owner FROM workspaces WHERE owner = ?").bind(owner).first();
  if (exists) return;
  const seed = [...seedKits, ...seedShelves].reverse().map(item =>
    db.prepare("INSERT OR IGNORE INTO records (owner,id,kind,data,version) VALUES (?,?,?,?,1)")
      .bind(owner, item.id, item.kind, JSON.stringify(item))
  );
  await db.batch([db.prepare("INSERT OR IGNORE INTO workspaces (owner) VALUES (?)").bind(owner), ...seed]);
}
async function initializeShelfGroups(db: D1Database, owner: string) {
  const existing = await db.prepare("SELECT id FROM records WHERE owner=? AND id IN (?,?,?)")
    .bind(owner,...shelfGroups.map(g => g.id)).all<{id:string}>();
  const ids = new Set(existing.results.map(r => r.id));
  const inserts = shelfGroups.filter(g => !ids.has(g.id)).flatMap(g => {
    const group = { kind:"shelf", id:g.id, name:g.name, version:1 };
    const compartment = { kind:"shelf", id:g.id + "-fach-1", name:"Fach 1", parentId:g.id, version:1 };
    return [group,compartment].map(item =>
      db.prepare("INSERT OR IGNORE INTO records (owner,id,kind,data,version) VALUES (?,?,?,?,1)")
        .bind(owner,item.id,"shelf",JSON.stringify(item)));
  });
  if (inserts.length) await db.batch(inserts);
}
function unpack(row: Row): RecordItem {
  return { ...JSON.parse(row.data), id: row.id, kind: row.kind, version: row.version };
}
export async function GET() {
  const ctx = await context();
  if (!ctx) return reply({ error: "Bitte anmelden." }, 401);
  await initialize(ctx.db, ctx.owner);
  await initializeShelfGroups(ctx.db, ctx.owner);
  const rows = await ctx.db.prepare("SELECT id,kind,data,version FROM records WHERE owner = ? AND kind IN ('kit','shelf') ORDER BY rowid DESC").bind(ctx.owner).all<Row>();
  return reply({ records: rows.results.map(unpack) });
}
function validate(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, n: number) => typeof v === "string" ? v.trim().slice(0,n) : "";
  const name = str(r.name, 150);
  if (!name || (r.kind !== "kit" && r.kind !== "shelf")) return null;
  if (r.kind === "shelf") {
    const parentId = str(r.parentId,80);
    if (!isShelfGroup(parentId)) return null;
    return { kind: "shelf", name, parentId };
  }
  if (!statuses.includes(r.status as never)) return null;
  const image = typeof r.image === "string" ? r.image : "";
  if (image && !/^\/kit-images\/[a-z0-9-]+\.jpg$/.test(image) && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) return null;
  if (image.length > 650000) return null;
  const referenceImages = r.referenceImages === undefined ? [] : r.referenceImages;
  if (!Array.isArray(referenceImages) || referenceImages.length > 3 || referenceImages.some(v =>
    typeof v !== "string" || v.length > 390000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v))) return null;
  const rawAccessories = r.accessories === undefined ? [] : r.accessories;
  if (!Array.isArray(rawAccessories) || rawAccessories.length > 20) return null;
  const accessories: Accessory[] = [];
  for (const raw of rawAccessories) {
    if (!raw || typeof raw !== "object") return null;
    const a = raw as Record<string,unknown>;
    const accessoryName = str(a.name,150);
    if (!accessoryName || !accessoryTypes.includes(a.type as never) || !accessoryStatuses.includes(a.status as never) ||
      !Number.isInteger(a.quantity) || Number(a.quantity) < 1 || Number(a.quantity) > 99) return null;
    const accessoryImage = typeof a.image === "string" ? a.image : "";
    if (accessoryImage && !/^\/api\/workshop\/assets\/[0-9a-f-]{36}$/.test(accessoryImage) &&
      !(accessoryImage.length <= 200000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(accessoryImage))) return null;
    if (a.printStatus && !printStatuses.includes(a.printStatus as never)) return null;
    const cost = str(a.cost,30);
    if (cost && (euroCents(cost) === null || euroCents(cost)! > 100000000)) return null;
    accessories.push({type:a.type as Accessory["type"], name:accessoryName, maker:str(a.maker,100),
      quantity:Number(a.quantity), status:a.status as Accessory["status"], notes:str(a.notes,1000),
      image:accessoryImage, printFile:str(a.printFile,200), printStatus:a.printStatus as Accessory["printStatus"] || undefined,
      cost, shopping:a.shopping === true && a.status === "Geplant"});
  }
  const rawSteps = r.steps === undefined ? [] : r.steps;
  if (!Array.isArray(rawSteps) || rawSteps.length > 40) return null;
  const steps: BuildStep[] = [];
  for (const raw of rawSteps) {
    if (!raw || typeof raw !== "object" || !str(raw.name,150) || typeof raw.done !== "boolean") return null;
    steps.push({name:str(raw.name,150),done:raw.done});
  }
  const progress = r.status === "Fertig" ? 100 : r.status === "Ungebaut" ? 0 : steps.length
    ? stepProgress(steps) : Math.max(0, Math.min(99, Number(r.progress) || 0));
  let catalogSource = "";
  try {
    const u = new URL(str(r.catalogSource,300));
    if (u.protocol === "https:" && ["www.tamiya.com","tamiya.com","revell.com","www.aoshima-bk.co.jp","www.fujimimokei.com"].includes(u.hostname)) catalogSource = u.href;
  } catch {}
  return { kind: "kit", name, manufacturer: str(r.manufacturer,80), number: str(r.number,60),
    scale: str(r.scale,30), status: r.status, progress, shelfId: str(r.shelfId,80),
    notes: str(r.notes,5000), price: str(r.price,30), image, referenceImages, accessories, steps, example: false,
    numberLabel: r.numberLabel === "JAN" ? "JAN" : "Artikelnummer", catalogSeries: catalogSource ? str(r.catalogSeries,100) : "", catalogSource };
}
async function shelfValid(db: D1Database, owner: string, data: Record<string, unknown>, updatingId?: string) {
  if (data.kind === "shelf" && data.parentId) {
    return !!await db.prepare("SELECT id FROM records WHERE owner=? AND id=? AND kind='shelf'")
      .bind(owner,String(data.parentId)).first();
  }
  if (data.kind !== "kit" || !data.shelfId) return true;
  if (isShelfGroup(String(data.shelfId))) return false;
  const shelf = await db.prepare("SELECT data FROM records WHERE owner=? AND id=? AND kind='shelf'")
    .bind(owner, String(data.shelfId)).first<{data:string}>();
  if (!shelf) return false;
  if (isShelfGroup(JSON.parse(shelf.data).parentId || "")) return true;
  // Keep an existing legacy assignment until the user chooses one of the three shelves.
  if (!updatingId) return false;
  const previous = await db.prepare("SELECT data FROM records WHERE owner=? AND id=? AND kind='kit'")
    .bind(owner,updatingId).first<{data:string}>();
  return !!previous && JSON.parse(previous.data).shelfId === data.shelfId;
}
export async function POST(req: Request) {
  const ctx = await context();
  if (!ctx) return reply({ error: "Bitte anmelden." }, 401);
  let body: unknown; try { body = await req.json(); } catch { return reply({ error: "Ungültige Eingabe." }, 400); }
  const data = validate(body);
  if (!data || !await shelfValid(ctx.db, ctx.owner, data)) return reply({ error: "Bitte Angaben und Regalplatz prüfen." }, 400);
  const id = crypto.randomUUID();
  let prepared: Awaited<ReturnType<typeof prepareAssets>>;
  try { prepared = await prepareAssets(ctx.db,ctx.owner,id,data); }
  catch { return reply({error:"Zubehörbild wurde nicht gefunden."},400); }
  await ctx.db.batch([...prepared.inserts,ctx.db.prepare("INSERT INTO records (owner,id,kind,data,version) VALUES (?,?,?,?,1)")
    .bind(ctx.owner,id,String(data.kind),JSON.stringify(prepared.data))]);
  return reply({ record: { ...prepared.data, id, version: 1 } }, 201);
}
export async function PUT(req: Request) {
  const ctx = await context();
  if (!ctx) return reply({ error: "Bitte anmelden." }, 401);
  let body: { id?: string; version?: number; record?: unknown };
  try { body = await req.json(); } catch { return reply({ error: "Ungültige Eingabe." }, 400); }
  const data = validate(body.record);
  if (!body.id || isShelfGroup(body.id) || !Number.isInteger(body.version) || !data || !await shelfValid(ctx.db, ctx.owner, data, body.id))
    return reply({ error: "Bitte Angaben und Regalplatz prüfen." }, 400);
  let prepared: Awaited<ReturnType<typeof prepareAssets>>;
  try { prepared = await prepareAssets(ctx.db,ctx.owner,body.id,data); }
  catch { return reply({error:"Zubehörbild wurde nicht gefunden."},400); }
  const results = await ctx.db.batch([...prepared.inserts,
    ctx.db.prepare("UPDATE records SET data=?,version=version+1 WHERE owner=? AND id=? AND version=? AND kind=?")
      .bind(JSON.stringify(prepared.data),ctx.owner,body.id,body.version!,String(data.kind))]);
  const changed = results[results.length - 1].meta.changes;
  await cleanAssets(ctx.db,ctx.owner,body.id);
  if (!changed) return reply({ error: "Der Eintrag wurde inzwischen geändert. Bitte neu laden." }, 409);
  return reply({ record: { ...prepared.data, id: body.id, version: body.version! + 1 } });
}
export async function DELETE(req: Request) {
  const ctx = await context();
  if (!ctx) return reply({ error: "Bitte anmelden." }, 401);
  const url = new URL(req.url);
  if (url.searchParams.get("keepTwo") === "1") {
    let body: {keepIds?: unknown};
    try { body = await req.json(); } catch { return reply({error:"Ungültige Eingabe."},400); }
    const ids = body.keepIds;
    if (!Array.isArray(ids) || ids.length !== 2 || ids.some(id => typeof id !== "string" || !id || id.length > 80) || ids[0] === ids[1])
      return reply({error:"Bitte genau zwei unterschiedliche Bausätze auswählen."},400);
    const kept = await ctx.db.prepare("SELECT id FROM records WHERE owner=? AND kind='kit' AND id IN (?,?)")
      .bind(ctx.owner,ids[0],ids[1]).all<{id:string}>();
    if (kept.results.length !== 2) return reply({error:"Die beiden ausgewählten Bausätze wurden nicht gefunden. Bitte neu laden."},409);
    const result = await ctx.db.prepare("DELETE FROM records WHERE owner=? AND kind='kit' AND id NOT IN (?,?) AND (SELECT COUNT(*) FROM records WHERE owner=? AND kind='kit' AND id IN (?,?))=2")
      .bind(ctx.owner,ids[0],ids[1],ctx.owner,ids[0],ids[1]).run();
    await cleanAssets(ctx.db,ctx.owner);
    return reply({ ok: true, deleted: result.meta.changes || 0 });
  }
  const id = url.searchParams.get("id"), version = Number(url.searchParams.get("version"));
  if (!id || !Number.isInteger(version)) return reply({ error: "Ungültiger Eintrag." }, 400);
  if (isShelfGroup(id)) return reply({ error: "Diese Regalgruppe kann nicht gelöscht werden." }, 400);
  const row = await ctx.db.prepare("SELECT kind FROM records WHERE owner=? AND id=?").bind(ctx.owner,id).first<{kind:string}>();
  if (row?.kind === "shelf") {
    const used = await ctx.db.prepare("SELECT id FROM records WHERE owner=? AND kind='kit' AND json_extract(data,'$.shelfId')=? LIMIT 1").bind(ctx.owner,id).first();
    if (used) return reply({ error: "Dieser Regalplatz enthält noch Bausätze." }, 409);
  }
  const result = await ctx.db.prepare("DELETE FROM records WHERE owner=? AND id=? AND version=?").bind(ctx.owner,id,version).run();
  if (!result.meta.changes) return reply({ error: "Der Eintrag wurde inzwischen geändert. Bitte neu laden." }, 409);
  if (row?.kind === "kit") await cleanAssets(ctx.db,ctx.owner,id);
  return reply({ ok: true });
}

