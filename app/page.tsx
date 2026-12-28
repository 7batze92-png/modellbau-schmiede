"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen, Box, Boxes, Check, CheckCircle2, ChevronRight,
  CloudCheck, CloudOff, FolderOpen, ImagePlus, Layers3, ClipboardList, Euro, ShoppingCart, Palette, Paintbrush, Printer, Hammer, BookText, BarChart3, NotebookPen,
  FileUp, LayoutDashboard, LoaderCircle, Menu, Pencil, Plus, ScanLine, Search, Settings2,
  Trash2, Wrench, X
} from "lucide-react";
import ScanDialog, { type KitDraft } from "@/app/scan-dialog";
import ImportDialog from "@/app/import-dialog";
import { CatalogBrowser, CatalogDialog } from "@/app/catalog-browser";
import { applyCatalog, catalog, type CatalogItem } from "@/lib/catalog";
import { type Kit, type Shelf, type RecordItem, type Status, type Accessory, type BuildStep, statuses, shelfGroups, isShelfGroup, shelfLabel, accessoryTypes, accessoryStatuses, printStatuses } from "@/lib/workshop";
import { euroCents, formatEuro, kitCosts, stepProgress } from "@/lib/planning";
import { resizeImage } from "@/lib/image-resize";
import AtelierWorkspace, { CollectionStatistics } from "@/app/atelier-workspace";
import { entryCategories, type EntryCategory } from "@/lib/atelier";
import { assetUrl, isStaticWorkshop, workshopFetch } from "@/lib/workspace-store";
import WorkspaceSettings, { useWorkspaceSync } from "@/app/workspace-settings";
import { saveScanReference } from "@/lib/scan-reference";
import { validJan } from "@/lib/recognition";

type Page = "overview" | "kits" | "shelves" | "projects" | "catalog" | "shopping" | "costs" | "print" | "statistics" | EntryCategory;
const isAtelierPage = (page:Page): page is EntryCategory|"print" => page === "print" || entryCategories.includes(page as EntryCategory);
type Editor = { kind: "kit"; item?: Kit; draft?: KitDraft; scanned?:boolean } | { kind: "shelf"; item?: Shelf; parentId?: string; defaultName?: string };
const kitScales = ["1:24", "1:12", "1:8"];
const nav = [
  { id: "overview" as const, label: "Übersicht", icon: LayoutDashboard, group:"Sammlung" },
  { id: "kits" as const, label: "Meine Bausätze", icon: Boxes, group:"Sammlung" },
  { id: "catalog" as const, label: "Bausatzkatalog", icon: BookOpen, group:"Sammlung" },
  { id: "shelves" as const, label: "Regale", icon: Layers3, group:"Sammlung" },
  { id: "projects" as const, label: "Bauprojekte", icon: Wrench, group:"Werkstatt" },
  { id: "paint" as const, label: "Farbdatenbank", icon: Palette, group:"Werkstatt" },
  { id: "paintPlan" as const, label: "Lackierplan", icon: Paintbrush, group:"Werkstatt" },
  { id: "tool" as const, label: "Werkzeuge", icon: Hammer, group:"Werkstatt" },
  { id: "print" as const, label: "3D-Druckwarteschlange", icon: Printer, group:"Werkstatt" },
  { id: "conversion" as const, label: "Umbauplanung", icon: ClipboardList, group:"Werkstatt" },
  { id: "diary" as const, label: "Bautagebuch", icon: NotebookPen, group:"Werkstatt" },
  { id: "wish" as const, label: "Wunschliste", icon: BookText, group:"Planung" },
  { id: "shopping" as const, label: "Einkaufsliste", icon: ShoppingCart, group:"Planung" },
  { id: "costs" as const, label: "Kostenübersicht", icon: Euro, group:"Planung" },
  { id: "statistics" as const, label: "Statistik", icon: BarChart3, group:"Planung" },
];
const blankKit = (): Omit<Kit,"id"|"version"> => ({
  kind: "kit", name: "", manufacturer: "", number: "", scale: "1:24", status: "Ungebaut",
  shelfId: "", progress: 0, notes: "", image: "", price: ""
});
function BrandMark() {
  return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 34 13 13h8l3 11 8-11h11l-8 21h-8l5-13-10 13h-6l-3-13-5 13Z" fill="currentColor"/><path d="M8 39h29M13 8h27" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".65"/></svg>;
}
function KitBlueprint({ kit }: { kit: Kit }) {
  const bike = /kawasaki|ducati|yamaha|honda (rc|cbr|vfr)/i.test(kit.name);
  return <div className="kit-blueprint" aria-hidden="true">
    <span className="blueprint-caption">MODELLBAUSATZ</span>
    <svg viewBox="0 0 320 140" fill="none" className="kit-line-art">
      {bike ? <g stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
        <circle cx="78" cy="99" r="23"/><circle cx="242" cy="99" r="23"/>
        <circle cx="78" cy="99" r="15"/><circle cx="242" cy="99" r="15"/>
        <path d="m78 99 37-29 31 29H78l38-43 38-9 29 11 22 17-28 15-31 9m96 0-22-47-17-12m17 12-36 6m-65 12-15-21-26 1-12-9 44 2 17 10m19-8 22-12 21 3 12 13"/>
        <path d="m131 77 17-10 23 5 5 17-30 10-15-22Zm-23-23 13 3m91-10 13-7" opacity=".7"/>
      </g> : <g stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <path d="m36 93 9-17 42-9 35-27 56-3 40 22 49 9 23 15-3 17-19 7H57L36 93Z"/>
        <path d="m46 77 55-5 31-25 43-3 35 19 52 9 19 12-52 3-40-7-84 3-45 8m41-19 88 8 37 7m-97-15 17-23 45-3 28 17-90 9Zm48-26 11 22m-119 31 23-5m130 2 37-4m-37-23 14 12"/>
        <ellipse cx="93" cy="100" rx="18" ry="20"/><ellipse cx="93" cy="100" rx="11" ry="13"/>
        <ellipse cx="237" cy="100" rx="18" ry="20"/><ellipse cx="237" cy="100" rx="11" ry="13"/>
      </g>}
    </svg>
    <span className="blueprint-scale">{kit.scale || "Maßstab offen"}</span>
  </div>;
}
async function request(method = "GET", data?: unknown, query = "") {
  const res = await workshopFetch("/api/workshop" + query, {
    method, cache: "no-store", headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined
  });
  const result = await res.json() as { records: RecordItem[]; record: RecordItem; error?: string };
  if (!res.ok) throw new Error(result.error || "Die Verbindung ist fehlgeschlagen.");
  return result;
}
function StatusBadge({ status }: { status: Status }) {
  return <span className={"status " + (status === "Fertig" ? "done" : status === "In Arbeit" || status === "Geplant" ? "working" : "unbuilt")}><i/>{status}</span>;
}
function KitCard({ kit, shelf, onClick, project }: { kit: Kit; shelf?: Shelf; onClick: () => void; project?: boolean }) {
  const progress = kit.status === "Fertig" ? 100 : kit.steps?.length && kit.status !== "Ungebaut" ? stepProgress(kit.steps) : kit.progress;
  return <button className="kit-card" onClick={onClick}>
    <div className={"kit-image " + (!kit.image ? "no-image" : "")}>
      {kit.image ? <img src={assetUrl(kit.image)} alt="" /> : <KitBlueprint kit={kit}/>}
      <span className="card-edit"><Pencil size={15}/></span>
    </div>
    <div className="kit-content">
      <div className="card-meta"><span className="maker">{kit.manufacturer || "Hersteller offen"}</span><StatusBadge status={kit.status}/></div>
      <h3>{kit.name}</h3>
      <div className="card-details"><span><Box size={14}/>{kit.scale || "Maßstab offen"}</span>{kit.number && <span>{kit.numberLabel === "JAN" ? "JAN" : "Nr."} {kit.number}</span>}</div>
      {project && <div className="progress-block"><div><span>Baufortschritt</span><strong>{progress}%</strong></div><div className="track"><i style={{width: progress + "%"}}/></div></div>}
      {!!kit.referenceImages?.length && <div className="reference-count"><ImagePlus size={14}/>{kit.referenceImages.length} Referenzbilder</div>}
      {!!kit.accessories?.length && <div className="reference-count"><Wrench size={14}/>{kit.accessories.length} Zurüstartikel</div>}
      <div className="card-location"><Layers3 size={15}/>{shelf ? shelfLabel(shelf) : "Ohne Regalplatz"}<ChevronRight size={16}/></div>
    </div>
  </button>;
}
function EditorDialog({ editor, shelves, onClose, onSave, onDelete }: {
  editor: Editor; shelves: Shelf[]; onClose: () => void;
  onSave: (record: unknown, original?: RecordItem, learnScan?:boolean) => Promise<void>;
  onDelete: (item: RecordItem) => Promise<void>;
}) {
  const [kit, setKit] = useState<Omit<Kit,"id"|"version">>(editor.kind === "kit" && editor.item ? editor.item : editor.kind === "kit" && editor.draft ? editor.draft : blankKit());
  const [shelfName, setShelfName] = useState(editor.kind === "shelf" ? editor.item?.name || editor.defaultName || "" : "");
  const [shelfParent, setShelfParent] = useState(editor.kind === "shelf" ? editor.item?.parentId || editor.parentId || "" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [learnScan,setLearnScan]=useState(editor.kind==="kit" && !!editor.scanned);
  const [previewReference, setPreviewReference] = useState<number | null>(null);
  const closeCatalog = useCallback(() => setCatalogOpen(false), []);
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (catalogOpen) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", key);
    return () => { document.body.style.overflow = old; window.removeEventListener("keydown", key); };
  }, [onClose, busy, catalogOpen]);
  const update = (key: keyof typeof kit, value: string | number) => setKit(prev => ({ ...prev, [key]: value }));
  const updateAccessory = (index: number, patch: Partial<Accessory>) => setKit(prev => ({
    ...prev, accessories: (prev.accessories || []).map((a,i) => i === index ? {...a,...patch} : a)
  }));
  const updateStep = (index: number, patch: Partial<BuildStep>) => setKit(prev => ({
    ...prev, steps:(prev.steps || []).map((s,i) => i === index ? {...s,...patch} : s)
  }));
  async function addAccessoryImage(file: File | undefined, index: number) {
    if (!file) return;
    setBusy(true); setError("");
    try { updateAccessory(index,{image:await resizeImage(file,190000)}); }
    catch { setError("Zubehörbild konnte nicht verarbeitet werden. Bitte JPG oder PNG wählen."); }
    finally { setBusy(false); }
  }
  function addAccessory() {
    setKit(prev => ({...prev,accessories:[...(prev.accessories || []),{
      type:"3D-gedruckte Felgen",name:"",maker:"",quantity:1,status:"Geplant",notes:""
    }]}));
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (editor.kind === "kit" && (kit.accessories || []).some(a => a.cost && euroCents(a.cost) === null)) {
      setError("Bitte Zubehörkosten als Betrag in Euro eingeben, zum Beispiel 12,50."); return;
    }
    if(editor.kind==="kit" && learnScan && (!kit.manufacturer.trim() || (!kit.number.trim() && !kit.jan?.trim()))) {
      setError("Für die Scan-Datenbank bitte Hersteller und Artikelnummer oder JAN ergänzen oder die Option abwählen."); return;
    }
    if(editor.kind==="kit" && learnScan && kit.jan && !validJan(kit.jan.trim())) {
      setError("Die JAN-Prüfziffer stimmt nicht. Bitte prüfen oder das JAN-Feld leeren."); return;
    }
    setBusy(true);
    try { await onSave(editor.kind === "kit" ? kit : { kind: "shelf", name: shelfName, parentId: shelfParent }, editor.item, editor.kind==="kit" && learnScan); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function remove() {
    if (!editor.item) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setBusy(true); setError("");
    try { await onDelete(editor.item); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  if (catalogOpen) return <CatalogDialog onClose={closeCatalog} onSelect={item => { setKit(prev => applyCatalog(prev,item)); setCatalogOpen(false); }}/>;
  return <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" tabIndex={-1} ref={dialogRef}>
      <div className="dialog-head"><div><div className="eyebrow">WERKSTATT</div><h2 id="dialog-title">{editor.item ? "Eintrag bearbeiten" : editor.kind === "kit" ? "Bausatz hinzufügen" : "Regalplatz hinzufügen"}</h2></div>
      <button className="icon-btn" onClick={onClose} aria-label="Schließen" disabled={busy}><X size={20}/></button></div>
      <form onSubmit={save}>
        {editor.kind === "shelf" ? <>
          <label>Regal<select required value={shelfParent} onChange={e => setShelfParent(e.target.value)}>
            <option value="" disabled>Regal wählen</option>{shelfGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select></label>
          <label>Fachname<input required maxLength={150} value={shelfName} onChange={e => setShelfName(e.target.value)} placeholder="z. B. Fach 2"/></label>
        </> :
        <>
          {!!catalog.length && <button type="button" className="catalog-inline" onClick={() => setCatalogOpen(true)}><BookOpen size={18}/>Aus Katalog wählen<ChevronRight size={16}/></button>}
          {kit.catalogSource && <a className="catalog-source" href={kit.catalogSource} target="_blank" rel="noopener noreferrer">Herstellerquelle{kit.catalogSeries ? " · " + kit.catalogSeries : ""}</a>}
          <div className="upload-row">
          <div className="upload-preview">{kit.image ? <img src={assetUrl(kit.image)} alt="Bausatzfoto"/> : <ImagePlus size={27}/>}</div>
            <div><label className="upload-label">Foto auswählen<input type="file" accept="image/*" onChange={async e => {
              const f = e.target.files?.[0]; if (!f) return;
              setError(""); setBusy(true);
              try { update("image", await resizeImage(f)); } catch { setError("Dieses Bildformat konnte nicht verarbeitet werden. Bitte JPG oder PNG wählen."); }
              finally { setBusy(false); }
            }}/></label>
            {kit.image && <button type="button" className="text-btn" onClick={() => update("image","")}>Foto entfernen</button>}</div>
          </div>
          <label>Modellname<input required maxLength={150} value={kit.name} onChange={e => update("name", e.target.value)} placeholder="z. B. Porsche 911 GT1"/></label>
          <div className="form-grid">
            <label>Hersteller<input value={kit.manufacturer} onChange={e => update("manufacturer",e.target.value)} placeholder="z. B. Tamiya"/></label>
            <label>{kit.numberLabel || "Artikelnummer"}<input value={kit.number} onChange={e => update("number",e.target.value)} placeholder="z. B. 24354"/></label>
            <label>JAN / Barcode (optional)<input inputMode="numeric" maxLength={13} value={kit.jan || ""} onChange={e=>update("jan",e.target.value)}/></label>
            <label>Maßstab<select value={kit.scale} onChange={e => update("scale",e.target.value)}>
              <option value="">Maßstab offen</option>
              {kit.scale && !kitScales.includes(kit.scale) && <option value={kit.scale} disabled>{kit.scale} (bisher)</option>}
              {kitScales.map(scale => <option key={scale} value={scale}>{scale}</option>)}
            </select></label>
            <label>Status<select value={kit.status} onChange={e => update("status",e.target.value as Status)}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
            <label>Regalplatz<select value={kit.shelfId} onChange={e => update("shelfId",e.target.value)}>
              <option value="">Ohne Regalplatz</option>
              {shelves.find(s => s.id === kit.shelfId && !s.parentId) && <option value={kit.shelfId} disabled>Bisheriger Platz · {shelves.find(s => s.id === kit.shelfId)?.name}</option>}
              {shelfGroups.map(g => <optgroup key={g.id} label={g.name}>{shelves.filter(s => s.parentId === g.id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}
            </select></label>
            <label>Kaufpreis (€)<input inputMode="decimal" value={kit.price} onChange={e => update("price",e.target.value)} placeholder="optional"/></label>
          </div>
          <label className="check-label"><input type="checkbox" checked={learnScan} onChange={e=>setLearnScan(e.target.checked)}/>Geprüfte Angaben in die private Scan-Datenbank übernehmen</label>
          <fieldset className="accessory-editor">
            <legend>Zurüstartikel</legend>
            <p>Felgen, Detail-Up-Sätze und weiteres Zubehör für diesen Bausatz.</p>
            {(kit.accessories || []).map((a,index) => <div className="accessory-row" key={index}>
              <div className="accessory-heading"><strong>Zubehör {index + 1}</strong>
                <button type="button" className="danger-btn" disabled={busy} onClick={() => setKit(prev => ({...prev,accessories:(prev.accessories || []).filter((_,i)=>i !== index)}))}><Trash2 size={15}/>Entfernen</button>
              </div>
              <div className="form-grid">
                <label>Art<select value={a.type} onChange={e => updateAccessory(index,{type:e.target.value as Accessory["type"],shopping:!e.target.value.startsWith("3D-") && a.status === "Geplant"})}>
                  {accessoryTypes.map(t => <option key={t}>{t}</option>)}
                </select></label>
                <label>Status<select value={a.status} onChange={e => updateAccessory(index,{status:e.target.value as Accessory["status"],shopping:e.target.value === "Geplant" && !!a.shopping})}>
                  {accessoryStatuses.map(s => <option key={s}>{s}</option>)}
                </select></label>
                <label>Bezeichnung<input required maxLength={150} value={a.name} placeholder="z. B. BBS RS 18 Zoll" onChange={e => updateAccessory(index,{name:e.target.value})}/></label>
                <label>Anzahl<input type="number" min={1} max={99} step={1} required value={a.quantity} onChange={e => updateAccessory(index,{quantity:Number(e.target.value)})}/></label>
              </div>
              <label>Hersteller / Quelle<input maxLength={100} value={a.maker} placeholder="z. B. eigener 3D-Druck" onChange={e => updateAccessory(index,{maker:e.target.value})}/></label>
              <label>Gesamtkosten für dieses Zubehör (€)<input inputMode="decimal" maxLength={30} value={a.cost || ""} placeholder="z. B. 12,50" onChange={e => updateAccessory(index,{cost:e.target.value})}/></label>
              {a.type.startsWith("3D-") && <div className="form-grid">
                <label>STL-Dateiname<input maxLength={200} value={a.printFile || ""} placeholder="felgen_124.stl" onChange={e => updateAccessory(index,{printFile:e.target.value})}/></label>
                <label>Druckstatus<select value={a.printStatus || "Geplant"} onChange={e => updateAccessory(index,{printStatus:e.target.value as Accessory["printStatus"]})}>
                  {printStatuses.map(s => <option key={s}>{s}</option>)}
                </select></label>
              </div>}
              {a.status === "Geplant" && <label className="check-label"><input type="checkbox" checked={!!a.shopping} onChange={e => updateAccessory(index,{shopping:e.target.checked})}/>Auf Einkaufsliste</label>}
              <div className="accessory-photo">
      {a.image && <img src={assetUrl(a.image)} alt={`Zubehörbild ${index + 1}`}/>}
                <label className="upload-label reference-upload"><ImagePlus size={16}/>{a.image ? "Bild ersetzen" : "Zubehörbild hinzufügen"}
                  <input type="file" accept="image/*" disabled={busy} onChange={e => {const file=e.target.files?.[0]; e.target.value=""; void addAccessoryImage(file,index);}}/>
                </label>
                {a.image && <button type="button" className="text-btn" onClick={() => updateAccessory(index,{image:""})}>Bild entfernen</button>}
              </div>
              <label>Notizen<input maxLength={1000} value={a.notes} placeholder="z. B. STL-Dateiname oder Artikelnummer" onChange={e => updateAccessory(index,{notes:e.target.value})}/></label>
            </div>)}
            {(kit.accessories?.length || 0) < 20 && <button type="button" className="outline-btn accessory-add" disabled={busy} onClick={addAccessory}><Plus size={16}/>Zurüstartikel hinzufügen</button>}
          </fieldset>
          <div className="cost-summary"><Euro size={17}/><span>Erfasste Gesamtkosten</span><strong>{formatEuro(kitCosts(kit).total)}</strong>
            {!!kitCosts(kit).missing && <small>{kitCosts(kit).missing} Preisangaben offen</small>}</div>
          <fieldset className="accessory-editor">
            <legend>Bauschritte</legend>
            <p>{kit.steps?.length ? `Fortschritt nach Arbeitsschritten · ${stepProgress(kit.steps)} %` : "Lege einzelne Arbeitsschritte für dein Modell an."}</p>
            {(kit.steps || []).map((s,index) => <div className="step-row" key={index}>
              <input type="checkbox" aria-label={`Schritt ${index + 1} erledigt`} checked={s.done} onChange={e => updateStep(index,{done:e.target.checked})}/>
              <input required maxLength={150} aria-label={`Name von Schritt ${index + 1}`} value={s.name} placeholder="Arbeitsschritt" onChange={e => updateStep(index,{name:e.target.value})}/>
              <button type="button" className="icon-btn" aria-label={`Schritt ${index + 1} entfernen`} onClick={() => setKit(prev => ({...prev,steps:(prev.steps || []).filter((_,i)=>i !== index)}))}><Trash2 size={16}/></button>
            </div>)}
            <div className="page-actions">
              {(kit.steps?.length || 0) < 40 && <button type="button" className="outline-btn" onClick={() => setKit(prev => ({...prev,steps:[...(prev.steps || []),{name:"",done:false}]}))}><Plus size={16}/>Schritt hinzufügen</button>}
              {!kit.steps?.length && <button type="button" className="outline-btn" onClick={() => setKit(prev => ({...prev,steps:["Teile prüfen","Trockenpassen","Grundieren","Lackieren","Montieren","Details und Decals"].map(name=>({name,done:false}))}))}><ClipboardList size={16}/>Standard-Schritte</button>}
            </div>
          </fieldset>
          <div className="reference-editor">
            <div className="reference-heading"><strong>Referenzbilder</strong><span>{kit.referenceImages?.length || 0}/3</span></div>
            <p>Zum Beispiel Lackierung, Umbauten oder Vorbildfotos.</p>
            <div className="reference-grid">{(kit.referenceImages || []).map((src,index) => <div className="reference-tile" key={index}>
              <button type="button" className="reference-thumb" aria-label={`Referenzbild ${index + 1} ansehen`} onClick={() => setPreviewReference(previewReference === index ? null : index)}><img src={src} alt={`Referenzbild ${index + 1}`}/></button>
              <button type="button" className="reference-remove" aria-label={`Referenzbild ${index + 1} entfernen`} onClick={() => {setKit(prev => ({...prev,referenceImages:(prev.referenceImages || []).filter((_,i)=>i !== index)})); setPreviewReference(null);}}><X size={15}/></button>
            </div>)}</div>
            {previewReference !== null && kit.referenceImages?.[previewReference] && <img className="reference-preview" src={kit.referenceImages[previewReference]} alt="Vergrößertes Referenzbild"/>}
            {(kit.referenceImages?.length || 0) < 3 && <label className="upload-label reference-upload"><ImagePlus size={16}/>Referenzbilder hinzufügen
              <input type="file" accept="image/*" multiple disabled={busy} onChange={async e => {
                const files = Array.from(e.target.files || []); e.target.value = "";
                if (!files.length) return;
                if (files.length + (kit.referenceImages?.length || 0) > 3) {setError("Es sind höchstens drei Referenzbilder pro Bausatz möglich."); return;}
                setError(""); setBusy(true);
                try {
                  const images: string[] = [];
                  for (const file of files) images.push(await resizeImage(file,390000));
                  setKit(prev => ({...prev,referenceImages:[...(prev.referenceImages || []),...images]}));
                } catch {setError("Bild konnte nicht verarbeitet werden. Bitte JPG oder PNG wählen.");}
                finally {setBusy(false);}
              }}/></label>}
          </div>
          {kit.status === "In Arbeit" && !kit.steps?.length && <label>Fortschritt · {kit.progress}%<input type="range" min="0" max="99" value={kit.progress} onChange={e => update("progress",Number(e.target.value))}/></label>}
          <label>Notizen<textarea rows={3} value={kit.notes} onChange={e => update("notes",e.target.value)} placeholder="Farben, Umbauten, nächste Schritte …"/></label>
        </>}
        {error && <p className="error" role="alert">{error}</p>}
        {confirmDelete && <p className="error">Eintrag wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.</p>}
        <div className="dialog-actions">
          {editor.item && <button type="button" className="danger-btn" onClick={remove} disabled={busy}><Trash2 size={16}/>{confirmDelete ? "Endgültig löschen" : "Löschen"}</button>}
          <span className="spacer"/><button type="button" className="secondary-btn" onClick={onClose} disabled={busy}>Abbrechen</button>
          <button type="submit" className="primary-btn" disabled={busy}>{busy ? <LoaderCircle size={17} className="spin"/> : <Check size={17}/>}Speichern</button>
        </div>
      </form>
    </div>
  </div>;
}
export default function Home() {
  const sync=useWorkspaceSync();
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [page, setPage] = useState<Page>("overview");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const closeScan = useCallback(() => setScanOpen(false), []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("Alle");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notice, setNotice] = useState("");
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [deleteAllError, setDeleteAllError] = useState("");
  const [keepFirst, setKeepFirst] = useState("");
  const [keepSecond, setKeepSecond] = useState("");
  const closeEditor = useCallback(() => setEditor(null), []);
  const selectCatalog = (item: CatalogItem) => setEditor({kind:"kit",draft:applyCatalog(blankKit(),item)});
  const reload = useCallback(async () => {
    try { const r = await request(); setRecords(r.records); setError(""); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(()=>{
    if(!isStaticWorkshop) return;
    const updated=()=>{void reload();};
    window.addEventListener("workshop-updated",updated);
    return ()=>window.removeEventListener("workshop-updated",updated);
  },[reload]);
  useEffect(() => {
    if (editor || scanOpen || importOpen) return;
    const onVisible = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(onVisible, 30000);
    return () => { document.removeEventListener("visibilitychange", onVisible); clearInterval(timer); };
  }, [editor, scanOpen, importOpen, reload]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(""), 3000); return () => clearTimeout(t); }, [notice]);
  const kits = useMemo(() => records.filter((r): r is Kit => r.kind === "kit"), [records]);
  const shelves = useMemo(() => records.filter((r): r is Shelf => r.kind === "shelf" && !isShelfGroup(r.id)).sort((a,b) => a.name.localeCompare(b.name,"de",{numeric:true})), [records]);
  const shelfMap = useMemo(() => new Map(shelves.map(s => [s.id,s])), [shelves]);
  const active = kits.filter(k => k.status === "In Arbeit");
  const finished = kits.filter(k => k.status === "Fertig");
  const shopping = kits.flatMap(kit => (kit.accessories || []).flatMap((a,index) => a.shopping && a.status === "Geplant" ? [{kit,a,index}] : []));
  const costTotal = kits.reduce((sum,k) => sum + kitCosts(k).total,0);
  const missingCosts = kits.reduce((sum,k) => sum + kitCosts(k).missing,0);
  const [purchaseBusy, setPurchaseBusy] = useState(false);
  async function markPurchased(kit: Kit, index: number) {
    if (purchaseBusy) return;
    setPurchaseBusy(true); setError("");
    try {
      const updated = {...kit,accessories:(kit.accessories || []).map((a,i) => i === index ? {...a,status:"Vorhanden" as const,shopping:false} : a)};
      const r = await request("PUT",{id:kit.id,version:kit.version,record:updated});
      setRecords(prev => prev.map(x => x.id === kit.id ? r.record : x));
      setNotice("Zubehör als vorhanden markiert.");
    } catch (e) {await reload(); setError((e as Error).message);}
    finally {setPurchaseBusy(false);}
  }
  const navigate = (p: Page, f = "Alle") => { setPage(p); setFilter(f); setSearch(""); setMobileMenu(false); window.scrollTo({top:0,behavior:"smooth"}); };
  const visible = kits.filter(k => {
    const q = search.toLocaleLowerCase("de");
    return (page !== "projects" || k.status === "Geplant" || k.status === "In Arbeit" || k.status === "Fertig") && (filter === "Alle" || k.status === filter) &&
      [k.name,k.manufacturer,k.number,k.scale,shelfMap.has(k.shelfId) ? shelfLabel(shelfMap.get(k.shelfId)!) : ""].join(" ").toLocaleLowerCase("de").includes(q);
  });
  async function save(record: unknown, original?: RecordItem, learnScan?:boolean) {
    const r = original ? await request("PUT",{id:original.id,version:original.version,record}) : await request("POST",record);
    setRecords(prev => original ? prev.map(x => x.id === original.id ? r.record : x) : [r.record,...prev]);
    setEditor(null);
    if(learnScan && r.record.kind==="kit") {
      try {await saveScanReference(r.record);setNotice("Bausatz und Scan-Referenz gespeichert.");}
      catch {setNotice("Bausatz gespeichert. Scan-Referenz konnte nicht gespeichert werden.");}
    } else setNotice("Eintrag gespeichert.");
  }
  async function remove(item: RecordItem) {
    await request("DELETE",undefined,"?id=" + encodeURIComponent(item.id) + "&version=" + item.version);
    setRecords(prev => prev.filter(r => r.id !== item.id)); setEditor(null); setNotice("Eintrag gelöscht.");
  }
  async function deleteOtherKits() {
    if (!keepFirst || !keepSecond || keepFirst === keepSecond) return;
    setDeletingAll(true); setDeleteAllError("");
    try {
      const response = await workshopFetch("/api/workshop?keepTwo=1", {method:"DELETE", headers:{"Content-Type":"application/json"}, body:JSON.stringify({keepIds:[keepFirst,keepSecond]})});
      const result = await response.json() as {deleted?:number; error?:string};
      if (!response.ok) throw new Error(result.error || "Löschen fehlgeschlagen.");
      setRecords(prev => prev.filter(r => r.kind !== "kit" || r.id === keepFirst || r.id === keepSecond));
      setDeleteAllOpen(false); setNotice((result.deleted || 0) + " Bausätze gelöscht.");
      await reload();
    } catch (e) { setDeleteAllError((e as Error).message); }
    finally { setDeletingAll(false); }
  }
  const title = nav.find(n => n.id === page)!.label;
  const stats = [
    { label: "Bausätze", value: kits.length, icon: Boxes, tone: "amber", action: () => navigate("kits") },
    { label: "In Arbeit", value: active.length, icon: Wrench, tone: "blue", action: () => navigate("projects","In Arbeit") },
    { label: "Fertig gebaut", value: finished.length, icon: CheckCircle2, tone: "green", action: () => navigate("projects","Fertig") },
    { label: "Regalplätze", value: shelves.filter(s => s.parentId).length, icon: Layers3, tone: "violet", action: () => navigate("shelves") }
  ];
  function addCompartment(parentId: string) {
    let number = 1;
    while (shelves.some(s => s.parentId === parentId && s.name.toLocaleLowerCase("de") === ("Fach " + number).toLocaleLowerCase("de"))) number++;
    setEditor({kind:"shelf",parentId,defaultName:"Fach " + number});
  }
  function renderShelfCard(s: Shelf) {
    const assigned = kits.filter(k => k.shelfId === s.id);
    return <section className="shelf-card" key={s.id}>
      <div className="shelf-head"><span className="stat-icon violet"><Layers3 size={21}/></span><div><h2>{s.name}</h2><p>{assigned.length} Bausätze</p></div>
        <button className="icon-btn" aria-label={s.name + " bearbeiten"} onClick={() => setEditor({kind:"shelf",item:s})}><Pencil size={17}/></button></div>
      {assigned.map(k => <button className="shelf-item" key={k.id} onClick={() => setEditor({kind:"kit",item:k})}><Box size={16}/><span>{k.name}</span><ChevronRight size={16}/></button>)}
    </section>;
  }
  return <div className="app-shell">
    {mobileMenu && <div className="mobile-backdrop" onClick={() => setMobileMenu(false)}/>}
    <aside className={"sidebar " + (mobileMenu ? "open" : "")}>
      <div className="brand"><div className="brand-icon"><BrandMark/></div><div><strong>Modellbau Schmiede</strong><span>WERKSTATT</span></div>
      <button className="mobile-close icon-btn" onClick={() => setMobileMenu(false)} aria-label="Menü schließen"><X size={20}/></button></div>
      <nav aria-label="Arbeitsbereiche">{["Sammlung","Werkstatt","Planung"].map(group => <div className="nav-group" key={group}>
        <div className="nav-label">{group.toLocaleUpperCase("de")}</div>
        {nav.filter(n=>n.group===group).map(n => <button key={n.id} className={"nav-item " + (page === n.id ? "selected" : "")} onClick={() => navigate(n.id)}><n.icon size={19} strokeWidth={1.8}/><span>{n.label}</span>{page === n.id && <i/>}</button>)}
      </div>)}</nav>
      <div className="sidebar-bottom"><div className="workspace-icon"><Box size={20}/></div><div><strong>Meine Werkstatt</strong><span>Privater Bereich</span></div></div>
    </aside>
    <div className="main-area">
      <header className="topbar"><div className="crumb"><button className="icon-btn menu-btn" aria-label="Menü öffnen" onClick={() => setMobileMenu(true)}><Menu size={21}/></button><span className="crumb-root">Werkstatt</span><ChevronRight size={15}/><strong>{title}</strong></div>
      <div className="header-actions"><button className="icon-btn" onClick={()=>setSettingsOpen(true)} aria-label="Sicherung und Geräte" title="Sicherung & Geräte"><Settings2 size={19}/></button>
      <button className={"sync " + (error || sync.status==="error" || sync.status==="conflict" ? "offline" : "")} onClick={() => isStaticWorkshop ? setSettingsOpen(true) : void reload()} title="Datenstatus">{error || sync.status==="error" ? <CloudOff size={17}/> : <CloudCheck size={17}/>}<span>{loading ? "Lädt …" : isStaticWorkshop ? sync.status==="off" ? "Lokal gespeichert" : sync.status==="syncing" ? "Abgleichen …" : sync.status==="conflict" ? "Konflikt prüfen" : sync.status==="error" ? "Abgleich prüfen" : "Synchronisiert" : "Synchronisiert"}</span></button></div></header>
      <main className="main-content">
        {error && <div className="error" role="alert">{error} <button className="text-btn" onClick={() => void reload()}>Erneut versuchen</button></div>}
        {page === "overview" ? <>
          <section className="hero"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line"/>DEINE SAMMLUNG</div>
          <h1>Deine Werkstatt</h1><p>Deine Bausätze, Bauprojekte und Regalplätze an einem Ort.</p>
          <div className="hero-actions"><button className="primary-btn" onClick={() => setScanOpen(true)}><ScanLine size={19}/>Foto scannen</button><button className="secondary-btn" onClick={() => setEditor({kind:"kit"})}><Plus size={18}/>Manuell hinzufügen</button></div></div>
          <div className="hero-art"><img src={assetUrl("/branding/modellbau-schmiede.png")} alt="Modellbau Schmiede"/></div></section>
          <section className="stats" aria-label="Sammlungsübersicht">{stats.map(s => <button className="stat" key={s.label} onClick={s.action}>
            <span className={"stat-icon " + s.tone}><s.icon size={22} strokeWidth={1.8}/></span><span className="stat-text"><strong>{loading ? "–" : s.value}</strong><span>{s.label}</span></span><ChevronRight className="stat-arrow" size={16}/>
          </button>)}</section>
          <section className="collection-section"><div className="section-head"><div><div className="eyebrow muted-eyebrow">SAMMLUNG</div><h2>Zuletzt erfasst</h2></div>
            <div className="page-actions"><button className="outline-btn" onClick={() => navigate("catalog")}><BookOpen size={16}/>Katalog</button><button className="outline-btn" onClick={() => navigate("kits")}>Alle Bausätze <ChevronRight size={16}/></button></div></div>
            <p className="section-description">Deine Bausätze im Überblick. Beispieldaten kannst du jederzeit bearbeiten.</p>
            {loading ? <div className="empty"><LoaderCircle className="spin"/> Sammlung wird geladen …</div> :
              kits.length ? <div className="card-grid">{kits.slice(0, 3).map(k => <KitCard key={k.id} kit={k} shelf={shelfMap.get(k.shelfId)} onClick={() => setEditor({kind:"kit",item:k})}/>)}</div> :
              <div className="empty"><Box/>Noch keine Bausätze erfasst.</div>}
          </section>
        </> : isAtelierPage(page) ? <AtelierWorkspace key={page} section={page} kits={kits}
          onOpenKit={kit=>setEditor({kind:"kit",item:kit})} onCreateKit={draft=>setEditor({kind:"kit",draft})}
          onUpdateKit={kit=>save(kit,kit)}/> : page === "statistics" ? <CollectionStatistics kits={kits}/> : page === "shopping" ? <>
          <div className="page-head"><div><div className="eyebrow muted-eyebrow">ZUBEHÖR</div><h1>Einkaufsliste</h1><p>Geplantes Zubehör, das du auf die Einkaufsliste gesetzt hast.</p></div></div>
          {shopping.length ? <div className="planning-list">{shopping.map(({kit,a,index}) => <section className="planning-row" key={kit.id + "-" + index}>
            {a.image ? <img className="planning-thumb" src={assetUrl(a.image)} alt=""/> : <span className="stat-icon violet"><ShoppingCart size={20}/></span>}
            <div className="planning-detail"><strong>{a.name}</strong><span>{a.quantity} × · {a.type} · {kit.name}</span><small>{a.maker || "Hersteller offen"}{euroCents(a.cost) !== null ? " · " + formatEuro(euroCents(a.cost)!) : ""}</small></div>
            <button className="outline-btn" onClick={() => setEditor({kind:"kit",item:kit})}><Pencil size={15}/>Bearbeiten</button>
            <button className="secondary-btn" disabled={purchaseBusy} onClick={() => void markPurchased(kit,index)}><Check size={16}/>Besorgt</button>
          </section>)}</div> : <div className="empty"><ShoppingCart size={25}/>Keine offenen Einkäufe. Aktiviere „Auf Einkaufsliste“ beim Zubehör eines Bausatzes.</div>}
        </> : page === "costs" ? <>
          <div className="page-head"><div><div className="eyebrow muted-eyebrow">SAMMLUNG</div><h1>Kostenübersicht</h1><p>Erfasste Kaufpreise und Zubehörkosten deiner Bausätze.</p></div></div>
          <div className="cost-total"><span>Erfasste Gesamtkosten</span><strong>{formatEuro(costTotal)}</strong>
            {!!missingCosts && <small>{missingCosts} Preisangaben offen</small>}</div>
          <div className="planning-list">{[...kits].sort((a,b)=>a.name.localeCompare(b.name,"de")).map(k => {
            const costs = kitCosts(k);
            return <section className="planning-row" key={k.id}><span className="stat-icon violet"><Euro size={20}/></span>
              <div className="planning-detail"><strong>{k.name}</strong><span>Bausatz {euroCents(k.price) === null ? "· Preis offen" : "· " + formatEuro(euroCents(k.price)!)}</span>
                {(k.accessories || []).map((a,i) => <small key={i}>{a.name} · {euroCents(a.cost) === null ? "Preis offen" : formatEuro(euroCents(a.cost)!)}</small>)}</div>
              <div className="cost-amount"><strong>{formatEuro(costs.total)}</strong>{!!costs.missing && <small>{costs.missing} offen</small>}</div>
              <button className="outline-btn" onClick={() => setEditor({kind:"kit",item:k})}><Pencil size={15}/>Bearbeiten</button>
            </section>;
          })}</div>
        </> : page === "catalog" ? <>
          <div className="page-head"><div><div className="eyebrow muted-eyebrow">SAMMLUNG</div><h1>Bausatzkatalog</h1><p>Die vorgegebenen Katalogeinträge wurden entfernt. Erfasse Bausätze per Scan oder manuell.</p></div></div>
          <CatalogBrowser onSelect={selectCatalog}/>
          <div className="page-actions"><button className="primary-btn" onClick={()=>setScanOpen(true)}><ScanLine size={17}/>Foto scannen</button>
            <button className="secondary-btn" onClick={()=>setEditor({kind:"kit"})}><Plus size={17}/>Manuell hinzufügen</button></div>
        </> : page === "shelves" ? <>
          <div className="page-head"><div><div className="eyebrow muted-eyebrow">LAGERUNG</div><h1>Regale</h1><p>Verwalte deine Regale, Fächer und die zugeordneten Bausätze.</p></div></div>
          {shelfGroups.map(g => {
            const compartments = shelves.filter(s => s.parentId === g.id);
            return <section className="shelf-section" key={g.id}>
              <div className="shelf-section-head"><h2><Layers3 size={21}/>{g.name}</h2>
                <button className="outline-btn" onClick={() => addCompartment(g.id)}><Plus size={16}/>Fach hinzufügen</button></div>
              {compartments.length ? <div className="shelf-grid">{compartments.map(renderShelfCard)}</div> : <p className="section-description">Noch keine Fächer.</p>}
            </section>;
          })}
          {shelves.some(s => !s.parentId) && <section className="shelf-section">
            <div className="shelf-section-head"><h2>Zuordnung ausstehend</h2></div>
            <p className="section-description">Ordne bisherige Platzangaben einem der drei Regale zu. Die zugehörigen Bausätze bleiben dabei zusammen.</p>
            {shelves.filter(s => !s.parentId).map(s => <button className="shelf-item" key={s.id} onClick={() => setEditor({kind:"shelf",item:s})}>
              <span>{s.name} · {kits.filter(k => k.shelfId === s.id).length} Bausätze</span><Pencil size={16}/>Zuordnen
            </button>)}
          </section>}
        </> : <>
          <div className="page-head"><div><div className="eyebrow muted-eyebrow">{page === "kits" ? "SAMMLUNG" : "WERKBANK"}</div><h1>{title}</h1>
          <p>{page === "kits" ? "Alle Bausätze deiner Sammlung." : "Geplante, begonnene und fertig gebaute Modelle."}</p></div>
          <div className="page-actions">{page === "kits" && <button className="secondary-btn" onClick={() => setImportOpen(true)}><FileUp size={18}/>Importieren</button>}<button className="secondary-btn" onClick={() => setScanOpen(true)}><ScanLine size={18}/>Foto scannen</button><button className="primary-btn" onClick={() => setEditor(page === "projects" ? {kind:"kit",draft:{...blankKit(),status:"Geplant"}} : {kind:"kit"})}><Plus size={18}/>{page === "projects" ? "Projekt planen" : "Bausatz hinzufügen"}</button></div></div>
          <div className="toolbar"><div className="search"><Search size={18}/><input aria-label="Bausätze suchen" placeholder="Modell, Hersteller oder Regal suchen" value={search} onChange={e => setSearch(e.target.value)}/></div>
          <div className="filter"><Settings2 size={17}/><select aria-label="Status filtern" value={filter} onChange={e => setFilter(e.target.value)}><option>Alle</option>{statuses.filter(s => page !== "projects" || ["Geplant","In Arbeit","Fertig"].includes(s)).map(s => <option key={s}>{s}</option>)}</select></div></div>
          <div className="result-count">{visible.length} {visible.length === 1 ? "Eintrag" : "Einträge"}</div>
          {page === "kits" && kits.length > 2 && <button className="danger-btn" onClick={() => {setDeleteAllError(""); setKeepFirst(""); setKeepSecond(""); setDeleteAllOpen(true);}}><Trash2 size={16}/>Sammlung bereinigen</button>}
          {visible.length ? <div className="card-grid">{visible.map(k => <KitCard key={k.id} kit={k} shelf={shelfMap.get(k.shelfId)} project={page === "projects"} onClick={() => setEditor({kind:"kit",item:k})}/>)}</div> :
            <div className="empty"><FolderOpen size={28}/>Keine passenden Einträge gefunden.</div>}
        </>}
        <footer className="footer"><BrandMark/><span>Modellbau Schmiede</span><i/>Dein privater Arbeitsbereich</footer>
      </main>
    </div>
    {scanOpen && <ScanDialog kits={kits} onClose={closeScan} onDraft={draft => { setScanOpen(false); setEditor({kind:"kit",scanned:true,draft:page === "projects" ? {...draft,status:"Geplant"} : draft}); }}/>}
    {settingsOpen && <WorkspaceSettings onClose={()=>setSettingsOpen(false)} sync={sync}/>}
    {importOpen && <ImportDialog records={records} request={request} onClose={() => setImportOpen(false)} onDone={reload}/>}
    {editor && <EditorDialog key={editor.kind + (editor.item?.id || "new")} editor={editor} shelves={shelves} onClose={closeEditor} onSave={save} onDelete={remove}/>}
    {deleteAllOpen && <div className="overlay"><div className="dialog" role="dialog" aria-modal="true" aria-labelledby="delete-all-title">
      <div className="dialog-head"><div><div className="eyebrow">SAMMLUNG</div><h2 id="delete-all-title">Zwei Bausätze behalten</h2></div></div>
      <p>Wähle die beiden Einträge, die erhalten bleiben sollen.</p>
      {[[keepFirst,setKeepFirst],[keepSecond,setKeepSecond]].map(([value,setValue],index) => <label key={index}>Bausatz {index + 1}
        <select value={value as string} onChange={e => (setValue as (v:string)=>void)(e.target.value)}>
          <option value="">Bitte auswählen</option>
          {[...kits].sort((a,b)=>a.name.localeCompare(b.name,"de")).map(k => <option key={k.id} value={k.id} disabled={k.id === (index === 0 ? keepSecond : keepFirst)}>{k.name} · {k.manufacturer} · {k.scale || "Maßstab offen"} · {shelfMap.has(k.shelfId) ? shelfLabel(shelfMap.get(k.shelfId)!) : "Ohne Regalplatz"}</option>)}
        </select></label>)}
      <p>{keepFirst && keepSecond && keepFirst !== keepSecond ? `Die übrigen ${kits.length - 2} Bausätze werden einschließlich Notizen und Baufortschritt dauerhaft gelöscht.` : "Alle anderen Bausätze werden dauerhaft gelöscht."} Regale, Fächer und Herstellerkatalog bleiben erhalten.</p>
      {deleteAllError && <p className="error" role="alert">{deleteAllError}</p>}
      <div className="dialog-actions"><span className="spacer"/><button className="secondary-btn" disabled={deletingAll} onClick={() => setDeleteAllOpen(false)}>Abbrechen</button>
        <button className="danger-btn" disabled={deletingAll || !keepFirst || !keepSecond || keepFirst === keepSecond} onClick={() => void deleteOtherKits()}><Trash2 size={16}/>{deletingAll ? "Löscht …" : "Übrige endgültig löschen"}</button></div>
    </div></div>}
    {notice && <div className="toast" role="status"><CheckCircle2 size={18}/>{notice}</div>}
  </div>;
}

