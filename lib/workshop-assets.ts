import type { Accessory } from "@/lib/workshop";

export async function prepareAssets(db: D1Database, owner: string, kitId: string, data: Record<string,unknown>) {
  const accessories = data.accessories as Accessory[] | undefined;
  const inserts: D1PreparedStatement[] = [];
  if (!accessories?.some(a => a.image)) return {data,inserts};
  const existing = await db.prepare("SELECT id FROM records WHERE owner=? AND kind='asset' AND json_extract(data,'$.kitId')=?")
    .bind(owner,kitId).all<{id:string}>();
  const allowed = new Set(existing.results.map(r => "/api/workshop/assets/" + r.id));
  const prepared = accessories.map(a => {
    if (!a.image) return a;
    if (!a.image.startsWith("data:")) {
      if (!allowed.has(a.image)) throw new Error("Zubehörbild wurde nicht gefunden.");
      return a;
    }
    const id = crypto.randomUUID();
    inserts.push(db.prepare("INSERT INTO records (owner,id,kind,data,version) VALUES (?,?,'asset',?,1)")
      .bind(owner,id,JSON.stringify({kitId,image:a.image})));
    return {...a,image:"/api/workshop/assets/" + id};
  });
  return {data:{...data,accessories:prepared},inserts};
}

export async function cleanAssets(db: D1Database, owner: string, kitId?: string) {
  // Only remove assets no longer referenced by the latest saved kit.
  await db.prepare(`DELETE FROM records AS asset WHERE asset.owner=? AND asset.kind='asset'
    AND (? IS NULL OR json_extract(asset.data,'$.kitId')=?)
    AND NOT EXISTS (SELECT 1 FROM records AS kit WHERE kit.owner=asset.owner AND kit.kind='kit'
      AND kit.id=json_extract(asset.data,'$.kitId') AND instr(kit.data,'/api/workshop/assets/' || asset.id)>0)`)
    .bind(owner,kitId || null,kitId || null).run();
}
