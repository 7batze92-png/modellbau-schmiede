"use client";
import { useState } from "react";
import { Check, FileUp, LoaderCircle, X } from "lucide-react";
import type { Kit, RecordItem, Shelf } from "@/lib/workshop";
import { isShelfGroup, shelfGroups, shelfLabel } from "@/lib/workshop";

type Entry = { sourceId: string; name: string; manufacturer: string; number: string; scale: string; shelf: string; notes: string };
type Request = (method: string, data?: unknown) => Promise<{ record: RecordItem }>;
const norm = (s: string) => s.toLocaleLowerCase("de").replace(/[^a-z0-9äöüß]/g, "");
function parseEntries(text: string): Entry[] {
  const raw: unknown = JSON.parse(text);
  if (!Array.isArray(raw) || !raw.length || raw.length > 500) throw new Error("Die Datei muss 1 bis 500 Einträge enthalten.");
  const seen = new Set<string>();
  return raw.map((v: unknown) => {
    if (!v || typeof v !== "object") throw new Error("Ungültiger Eintrag.");
    const r = v as Record<string, unknown>;
    const str = (key: string, max: number) => typeof r[key] === "string" ? (r[key] as string).trim().slice(0,max) : "";
    const e = { sourceId: str("sourceId",80), name: str("name",150), manufacturer: str("manufacturer",80),
      number: str("number",60), scale: str("scale",30), shelf: str("shelf",150), notes: str("notes",4000) };
    if (!e.sourceId || !e.name || !/^[a-zA-Z0-9_-]+$/.test(e.sourceId) || seen.has(e.sourceId))
      throw new Error("Jeder Eintrag benötigt einen eindeutigen Namen und eine gültige sourceId.");
    seen.add(e.sourceId);
    return e;
  });
}
export default function ImportDialog({ records, request, onClose, onDone }: {
  records: RecordItem[]; request: Request; onClose: () => void; onDone: () => Promise<void>;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [file, setFile] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState("");
  async function importEntries() {
    setBusy(true); setError(""); setProgress(0); setResult("");
    const current = [...records];
    const used = new Set<string>();
    let added = 0, updated = 0, skipped = 0;
    try {
      for (const [i,e] of entries.entries()) {
        const marker = `[Foto-Inventur ${e.sourceId}]`;
        const kits = current.filter((r): r is Kit => r.kind === "kit");
        const marked = kits.find(k => k.notes?.includes(marker));
        if (marked) { used.add(marked.id); skipped++; setProgress(i+1); continue; }
        const matches = kits.filter(k => !used.has(k.id) && norm(k.name) === norm(e.name) &&
          norm(k.manufacturer) === norm(e.manufacturer) && (!k.scale || !e.scale || k.scale === e.scale));
        const existing = matches.find(k => !k.example) || matches.find(k => k.example);
        if (existing && !existing.example) { used.add(existing.id); skipped++; setProgress(i+1); continue; }
        let shelfId = "";
        let previousShelf = "";
        if (e.shelf) {
          const group = shelfGroups.find(g => e.shelf.toLocaleLowerCase("de").startsWith(g.name.toLocaleLowerCase("de")));
          if (group) {
            const name = e.shelf.slice(group.name.length).replace(/^[\s·/|–-]+/, "").trim() || "Fach 1";
            let shelf = current.find((r): r is Shelf => r.kind === "shelf" && !isShelfGroup(r.id) &&
              r.parentId === group.id && norm(shelfLabel(r)) === norm(group.name + " " + name));
            if (!shelf) {
              const response = await request("POST",{kind:"shelf",name,parentId:group.id});
              shelf = response.record as Shelf; current.push(shelf);
            }
            shelfId = shelf.id;
          } else {
            previousShelf = "Bisheriger Regalplatz: " + e.shelf;
          }
        }
        const kit = { kind:"kit", name:e.name, manufacturer:e.manufacturer, number:e.number, scale:e.scale,
          status:"Unbekannt", progress:0, shelfId, notes: [marker,previousShelf,e.notes].filter(Boolean).join(" "),
          image:existing?.image || "", price:"" };
        const response = existing
          ? await request("PUT",{id:existing.id,version:existing.version,record:kit})
          : await request("POST",kit);
        const saved = response.record as Kit;
        if (existing) { current.splice(current.findIndex(r => r.id === existing.id),1,saved); updated++; }
        else { current.push(saved); added++; }
        used.add(saved.id); setProgress(i+1);
      }
      setResult(`${added} hinzugefügt, ${updated} Beispiele übernommen, ${skipped} vorhandene übersprungen.`);
      await onDone();
    } catch (e) {
      setError((e as Error).message + " Bereits gespeicherte Einträge bleiben erhalten. Ein erneuter Import überspringt markierte Einträge.");
      await onDone();
    } finally { setBusy(false); }
  }
  return <div className="overlay"><div className="dialog import-dialog" role="dialog" aria-modal="true" aria-labelledby="import-title">
    <div className="dialog-head"><div><div className="eyebrow">SAMMLUNG</div><h2 id="import-title">Sammlung importieren</h2></div>
      <button className="icon-btn" onClick={onClose} disabled={busy} aria-label="Schließen"><X size={20}/></button></div>
    <p>Wähle eine Inventurdatei im JSON-Format. Vorhandene passende Einträge bleiben erhalten. Passende Beispieldaten werden übernommen.</p>
    <label className="upload-label"><FileUp size={18}/>Inventurdatei auswählen
      <input type="file" accept=".json,application/json" disabled={busy} onChange={async e => {
        const f=e.target.files?.[0]; if (!f) return;
        setError(""); setResult(""); setEntries([]); setFile(f.name);
        try { setEntries(parseEntries(await f.text())); } catch (err) { setError((err as Error).message); }
      }}/></label>
    {entries.length > 0 && <p>{file} · {entries.length} Einträge</p>}
    {busy && <p role="status">Importiert {progress} von {entries.length} …</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {result && <p role="status">{result}</p>}
    <div className="dialog-actions"><span className="spacer"/><button className="secondary-btn" onClick={onClose} disabled={busy}>Schließen</button>
      <button className="primary-btn" disabled={busy || !entries.length || !!result} onClick={() => void importEntries()}>
        {busy ? <LoaderCircle className="spin" size={17}/> : <Check size={17}/>}Importieren</button></div>
  </div></div>;
}
