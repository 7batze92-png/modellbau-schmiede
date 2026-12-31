"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, ClipboardList, ImagePlus, Paintbrush, Plus, Printer, Search, Trash2, X } from "lucide-react";
import { entryInfo, entryStatuses, linkedCategory, paintBrands, paintFinishes, paintSeries, type AtelierEntry, type EntryCategory } from "@/lib/atelier";
import { printStatuses, type Kit, type Accessory } from "@/lib/workshop";
import { resizeImage } from "@/lib/image-resize";
import { euroCents, formatEuro, kitCosts } from "@/lib/planning";
import { paintCatalog } from "@/lib/paint-catalog";
import { workshopFetch, assetUrl, isStaticWorkshop } from "@/lib/workspace-store";
import VehicleDesigner from "@/app/vehicle-designer";
import { VehiclePreview } from "@/app/vehicle-preview";

type Draft = Omit<AtelierEntry,"id"|"version">;
type KitDraft = Omit<Kit,"id"|"version">;
type WorkspaceProps = {
  section:EntryCategory|"print"; kits:Kit[]; onOpenKit:(kit:Kit)=>void;
  onCreateKit:(draft:KitDraft)=>void; onUpdateKit:(kit:Kit)=>Promise<void>;
};
async function entryRequest(method:string, body?:unknown, query="") {
  const res=await workshopFetch("/api/workshop/entries"+query,{method,cache:"no-store",
    headers:body ? {"Content-Type":"application/json"} : undefined,body:body ? JSON.stringify(body) : undefined});
  const result=await res.json() as {entries?:AtelierEntry[];entry?:AtelierEntry;error?:string};
  if (!res.ok) throw new Error(result.error || "Die Verbindung ist fehlgeschlagen.");
  return result;
}
function newDraft(category:EntryCategory):Draft {
  return {kind:"entry",category,name:"",kitId:"",maker:"",series:"",code:"",color:category === "paint" ? "#808080" : "",
    finish:"",quantity:0,location:"",status:entryStatuses[category]?.[0] || "",cost:"",url:"",notes:"",
    date:category === "diary" ? new Date().toLocaleDateString("sv-SE") : "",paintId:"",surface:"",method:"",scale:"",
    image:"",beforeImage:"",afterImage:""};
}
function EntryEditor({category,entry,kits,paints,onClose,onSaved,onRemoved}:{
  category:EntryCategory;entry?:AtelierEntry;kits:Kit[];paints:AtelierEntry[];
  onClose:()=>void;onSaved:(entry:AtelierEntry)=>void;onRemoved:(id:string)=>void;
}) {
  const [draft,setDraft]=useState<Draft>(entry || newDraft(category));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [confirm,setConfirm]=useState(false);
  const [catalogSeries,setCatalogSeries]=useState("");
  const [catalogQuery,setCatalogQuery]=useState("");
  const [catalogChoice,setCatalogChoice]=useState("");
  const catalogMatches=useMemo(()=>{
    const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9äöü]+/g,"");
    const query=normalize(catalogQuery);
    return paintCatalog.filter(p=>(!catalogSeries || p.series===catalogSeries) &&
      normalize([p.maker,p.series,p.code,p.name].join(" ")).includes(query));
  },[catalogSeries,catalogQuery]);
  const set = <K extends keyof Draft>(key:K,value:Draft[K]) => setDraft(prev=>({...prev,[key]:value}));
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{if(e.key==="Escape" && !busy) onClose();};
    window.addEventListener("keydown",handler);
    return ()=>window.removeEventListener("keydown",handler);
  },[busy,onClose]);
  async function upload(file:File|undefined,field:"image"|"beforeImage"|"afterImage") {
    if (!file) return;
    setBusy(true);setError("");
    try {set(field,await resizeImage(file,380000));}
    catch {setError("Bild konnte nicht verarbeitet werden. Bitte JPG oder PNG wählen.");}
    finally {setBusy(false);}
  }
  async function save(e:React.FormEvent) {
    e.preventDefault();setError("");
    if (draft.cost && euroCents(draft.cost) === null) {setError("Bitte einen gültigen Eurobetrag eingeben.");return;}
    setBusy(true);
    try {
      const result=entry ? await entryRequest("PUT",{id:entry.id,version:entry.version,entry:draft}) : await entryRequest("POST",draft);
      if (!result.entry) throw new Error("Eintrag konnte nicht gespeichert werden.");
      onSaved(result.entry);onClose();
    } catch (e) {setError((e as Error).message);} finally {setBusy(false);}
  }
  async function remove() {
    if (!entry) return;
    if (!confirm) {setConfirm(true);return;}
    setBusy(true);setError("");
    try {await entryRequest("DELETE",undefined,"?id="+encodeURIComponent(entry.id)+"&version="+entry.version);onRemoved(entry.id);onClose();}
    catch (e) {setError((e as Error).message);} finally {setBusy(false);}
  }
  function imageField(field:"image"|"beforeImage"|"afterImage",label:string) {
    return <div className="atelier-image-field">
      {draft[field] && <img src={draft[field]} alt={label}/>}
      <label className="upload-label reference-upload"><ImagePlus size={16}/>{label}
        <input type="file" accept="image/*" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";void upload(f,field);}}/>
      </label>
      {draft[field] && <button type="button" className="text-btn" onClick={()=>set(field,"")}>Bild entfernen</button>}
    </div>;
  }
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget && !busy) onClose();}}>
    <div className="dialog atelier-dialog" role="dialog" aria-modal="true" aria-labelledby="atelier-dialog-title">
      <div className="dialog-head"><div><div className="eyebrow">{entryInfo[category].title}</div>
        <h2 id="atelier-dialog-title">{entry ? "Eintrag bearbeiten" : entryInfo[category].singular+" hinzufügen"}</h2></div>
        <button className="icon-btn" disabled={busy} onClick={onClose} aria-label="Schließen"><X size={20}/></button></div>
      <form onSubmit={save}>
        {category==="paint" && !entry && <>
          <label>Farbserie im Katalog<select value={catalogSeries} onChange={e=>{setCatalogSeries(e.target.value);setCatalogChoice("");}}>
            <option value="">Alle fünf Serien</option>{paintSeries.map(s=><option key={s} value={s}>{s==="Model Air" || s==="Game Air" ? "Vallejo" : "Tamiya"} {s}</option>)}
          </select></label>
          <label>Farbe suchen<input type="search" value={catalogQuery} placeholder="Farbname oder Nummer" onChange={e=>{setCatalogQuery(e.target.value);setCatalogChoice("");}}/></label>
          <label>Aus Herstellerkatalog wählen<select value={catalogChoice} onChange={e=>{
            const key=e.target.value;setCatalogChoice(key);
            const p=catalogMatches.find(c=>c.series+"|"+c.code===key);
            if (p) setDraft(prev=>({...prev,name:p.name,maker:p.maker,series:p.series,code:p.code,finish:p.finish,color:p.color,url:p.url}));
          }}>
            <option value="">{catalogMatches.length ? "Farbe auswählen" : "Keine Farbe gefunden"}</option>
            {paintSeries.map(s=>{
              const matches=catalogMatches.filter(p=>p.series===s);
              return matches.length ? <optgroup key={s} label={(s==="Model Air" || s==="Game Air" ? "Vallejo " : "Tamiya ")+s}>
                {matches.map(p=><option key={p.code} value={p.series+"|"+p.code}>{p.code} · {p.name}</option>)}
              </optgroup> : null;
            })}
          </select><small>Herstellerangaben zu Nummer und Name. Bildschirmfarben sind Näherungswerte. Bestand selbst eintragen.</small></label>
          {catalogChoice && draft.url && <a className="text-btn" href={draft.url} target="_blank" rel="noopener noreferrer">Herstellerquelle öffnen</a>}
        </>}
        <label>Bezeichnung<input required maxLength={150} value={draft.name} onChange={e=>set("name",e.target.value)}/></label>
        {linkedCategory(category) && <label>Bausatz<select required value={draft.kitId || ""} onChange={e=>set("kitId",e.target.value)}>
          <option value="">Bausatz auswählen</option>{kits.map(k=><option key={k.id} value={k.id}>{k.name} · {k.manufacturer} · {k.scale}</option>)}
        </select></label>}
        {["paint","tool","wish"].includes(category) && <label>Hersteller<input list={category==="paint" ? "paint-brands" : undefined} maxLength={100}
          value={draft.maker || ""} onChange={e=>set("maker",e.target.value)}/>
          {category==="paint" && <datalist id="paint-brands">{paintBrands.map(b=><option key={b} value={b}/>)}</datalist>}</label>}
        {category==="paint" && <>
          <div className="form-grid">
            <label>Serie<select value={draft.series || ""} onChange={e=>set("series",e.target.value)}>
              <option value="">Offen</option>
              {draft.series && !paintSeries.includes(draft.series as never) && <option value={draft.series}>{draft.series}</option>}
              {paintSeries.map(s=><option key={s}>{s}</option>)}
            </select></label>
            <label>Farbnummer<input maxLength={80} value={draft.code || ""} placeholder="z. B. XF-1" onChange={e=>set("code",e.target.value)}/></label>
            <label>Oberfläche<select value={draft.finish || ""} onChange={e=>set("finish",e.target.value)}>
              <option value="">Offen</option>{paintFinishes.map(f=><option key={f}>{f}</option>)}</select></label>
            <label>Farbmuster<input type="color" value={draft.color || "#808080"} onChange={e=>set("color",e.target.value)}/></label>
            <label>Bestand<input type="number" min={0} max={9999} value={draft.quantity || 0} onChange={e=>set("quantity",Number(e.target.value))}/></label>
          </div>
          <label>Lagerort<input maxLength={100} value={draft.location || ""} onChange={e=>set("location",e.target.value)}/></label>
          <label>Quelllink<input type="url" maxLength={500} value={draft.url || ""} onChange={e=>set("url",e.target.value)}/></label>
        </>}
        {category==="tool" && <label>Aufbewahrungsort<input maxLength={100} value={draft.location || ""} onChange={e=>set("location",e.target.value)}/></label>}
        {category==="wish" && <>
          <div className="form-grid">
            <label>Maßstab<select value={draft.scale || ""} onChange={e=>set("scale",e.target.value)}>
              <option value="">Offen</option>{["1:24","1:12","1:8"].map(s=><option key={s}>{s}</option>)}</select></label>
            <label>Wunschpreis (€)<input inputMode="decimal" value={draft.cost || ""} onChange={e=>set("cost",e.target.value)}/></label>
          </div>
          <label>Link zum Angebot<input type="url" maxLength={500} placeholder="https://" value={draft.url || ""} onChange={e=>set("url",e.target.value)}/></label>
        </>}
        {category==="paintPlan" && <>
          <label>Bauteil / Fläche<input maxLength={150} value={draft.surface || ""} placeholder="z. B. Karosserie" onChange={e=>set("surface",e.target.value)}/></label>
          <label>Farbe<select value={draft.paintId || ""} onChange={e=>set("paintId",e.target.value)}>
            <option value="">Noch keine Farbe gewählt</option>{paints.map(p=><option key={p.id} value={p.id}>{p.maker} {p.series} {p.code} · {p.name}</option>)}
          </select></label>
          <label>Methode<input maxLength={80} placeholder="z. B. Airbrush, Pinsel" value={draft.method || ""} onChange={e=>set("method",e.target.value)}/></label>
        </>}
        {category==="diary" && <label>Datum<input required type="date" value={draft.date || ""} onChange={e=>set("date",e.target.value)}/></label>}
        {entryStatuses[category] && <label>Status<select value={draft.status || ""} onChange={e=>set("status",e.target.value)}>
          {entryStatuses[category]!.map(s=><option key={s}>{s}</option>)}</select></label>}
        {category==="conversion" ? <div className="atelier-image-pair">{imageField("beforeImage","Vorher-Bild")}{imageField("afterImage","Nachher-Bild")}</div>
          : ["paint","tool","wish","diary"].includes(category) && imageField("image","Bild hinzufügen")}
        <label>Notizen<textarea rows={3} maxLength={5000} value={draft.notes || ""} onChange={e=>set("notes",e.target.value)}/></label>
        {error && <p className="error" role="alert">{error}</p>}
        {confirm && <p className="error">Diesen Eintrag endgültig löschen?</p>}
        <div className="dialog-actions">
          {entry && <button type="button" className="danger-btn" disabled={busy} onClick={()=>void remove()}><Trash2 size={16}/>{confirm ? "Endgültig löschen" : "Löschen"}</button>}
          <span className="spacer"/><button type="button" className="secondary-btn" disabled={busy} onClick={onClose}>Abbrechen</button>
          <button type="submit" className="primary-btn" disabled={busy}><Check size={16}/>Speichern</button>
        </div>
      </form>
    </div>
  </div>;
}

export default function AtelierWorkspace({section,kits,onOpenKit,onCreateKit,onUpdateKit}:WorkspaceProps) {
  const [entries,setEntries]=useState<AtelierEntry[]>([]);
  const [editing,setEditing]=useState<AtelierEntry|"new"|null>(null);
  const [designEditing,setDesignEditing]=useState<AtelierEntry|"new"|null>(null);
  const [loading,setLoading]=useState(section!=="print");
  const [error,setError]=useState("");
  const [query,setQuery]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(section==="print") return;
    let active=true;
    const load=()=>{void entryRequest("GET",undefined,section==="paintPlan" ? "" : "?category="+section).then(r=>{if(active){setEntries(r.entries || []);setError("");}})
      .catch(e=>{if(active) setError(e.message);}).finally(()=>{if(active) setLoading(false);});};
    load();
    if(isStaticWorkshop) window.addEventListener("workshop-updated",load);
    return ()=>{active=false;window.removeEventListener("workshop-updated",load);};
  },[section]);
  const kitMap=useMemo(()=>new Map(kits.map(k=>[k.id,k])),[kits]);
  const paints=entries.filter(e=>e.category==="paint");
  const visible=entries.filter(e=>e.category===section &&
    [e.name,e.maker,e.series,e.code,e.location,kitMap.get(e.kitId || "")?.name].join(" ").toLocaleLowerCase("de").includes(query.toLocaleLowerCase("de")))
    .sort((a,b)=>section==="diary" ? (b.date || "").localeCompare(a.date || "") : a.name.localeCompare(b.name,"de"));
  const queue=kits.flatMap(kit=>(kit.accessories || []).flatMap((a,index)=>a.type.startsWith("3D-") ? [{kit,a,index}] : []))
    .sort((a,b)=>a.kit.name.localeCompare(b.kit.name,"de"));
  async function changePrint(kit:Kit,index:number,status:Accessory["printStatus"]) {
    setBusy(true);setError("");
    try {await onUpdateKit({...kit,accessories:(kit.accessories || []).map((a,i)=>i===index ? {...a,printStatus:status} : a)});}
    catch(e){setError((e as Error).message);} finally{setBusy(false);}
  }
  if(section==="print") return <>
    <div className="page-head"><div><div className="eyebrow muted-eyebrow">WERKBANK</div><h1>3D-Druckwarteschlange</h1>
      <p>Geplante Druckteile und ihr aktueller Druckstatus.</p></div></div>
    {error && <p className="error" role="alert">{error}</p>}
    {queue.length ? <div className="planning-list">{queue.map(({kit,a,index})=><section className="planning-row" key={kit.id+"-"+index}>
      {a.image ? <img className="planning-thumb" src={assetUrl(a.image)} alt=""/> : <span className="stat-icon violet"><Printer size={20}/></span>}
      <div className="planning-detail"><strong>{a.name}</strong><span>{kit.name} · {a.quantity} ×</span><small>{a.printFile || "STL-Dateiname offen"}</small></div>
      <label className="queue-select">Druckstatus<select disabled={busy} value={a.printStatus || "Geplant"}
        onChange={e=>void changePrint(kit,index,e.target.value as Accessory["printStatus"])}>{printStatuses.map(s=><option key={s}>{s}</option>)}</select></label>
      <button className="outline-btn" onClick={()=>onOpenKit(kit)}>Bausatz <ChevronRight size={15}/></button>
    </section>)}</div> : <div className="empty"><Printer size={25}/>Füge einem Bausatz ein 3D-Druckteil hinzu, um es hier zu sehen.</div>}
  </>;
  const info=entryInfo[section];
  return <>
    <div className="page-head"><div><div className="eyebrow muted-eyebrow">WERKSTATT</div><h1>{info.title}</h1><p>{info.description}</p></div>
      <button className="primary-btn" onClick={()=>setEditing("new")}><Plus size={18}/>{info.singular} hinzufügen</button></div>
    {section==="paintPlan" && <section className="vehicle-intro">
      <div><h2>Fahrzeug-Lackierungsplaner</h2><p>Gestalte einzelne Flächen einer Fahrzeugvorlage oder eines eigenen Fotos mit deinen Farben.</p></div>
      <button className="primary-btn" onClick={()=>setDesignEditing("new")}><Paintbrush size={18}/>Fahrzeug gestalten</button>
    </section>}
    <div className="toolbar"><div className="search"><Search size={18}/><input aria-label="Einträge suchen" placeholder="Einträge suchen" value={query} onChange={e=>setQuery(e.target.value)}/></div></div>
    {error && <p className="error" role="alert">{error}</p>}
    {loading ? <div className="empty">Einträge werden geladen …</div> : visible.length ? <div className="atelier-grid">
      {visible.map(e=>{
        const kit=kitMap.get(e.kitId || ""), paint=paints.find(p=>p.id===e.paintId);
        return <article className="atelier-card" key={e.id}>
          {e.vehicleDesign ? <div className="vehicle-card-preview"><VehiclePreview design={e.vehicleDesign}/></div> :
          e.category==="conversion" && (e.beforeImage || e.afterImage) ? <div className="atelier-image-pair">
            {[["Vorher",e.beforeImage],["Nachher",e.afterImage]].map(([label,src])=><div key={label} className="atelier-pair-cell">
              {src ? <img src={src} alt={label}/> : <span>Bild offen</span>}<small>{label}</small></div>)}</div>
            : e.image ? <img className="atelier-card-image" src={assetUrl(e.image)} alt=""/> : null}
          <div className="atelier-card-body">
            <div className="atelier-card-top">{e.category==="paint" && <span className="paint-swatch" style={{background:e.color || "#808080"}}/>}
              <strong>{e.name}</strong>{e.status && <span className="atelier-tag">{e.status}</span>}</div>
            {e.maker && <p>{e.maker}{e.series ? " "+e.series : ""}{e.code ? " · "+e.code : ""}</p>}
            {e.category==="paint" && <p>{e.finish || "Oberfläche offen"} · Bestand {e.quantity || 0}</p>}
            {e.location && <p>Ort · {e.location}</p>}
            {e.date && <p>{new Date(e.date+"T12:00:00").toLocaleDateString("de-DE")}</p>}
            {e.kitId && <p>{kit ? kit.name : "Bausatz nicht mehr vorhanden"}</p>}
            {e.surface && <p>Fläche · {e.surface}</p>}
            {paint && <p>Farbe · {paint.maker} {paint.series} {paint.code} {paint.name}</p>}
            {e.method && <p>Methode · {e.method}</p>}
            {e.cost && euroCents(e.cost)!==null && <p>{formatEuro(euroCents(e.cost)!)}</p>}
            {e.notes && <p className="atelier-notes">{e.notes}</p>}
            <div className="atelier-card-actions">
              {e.vehicleDesign && <button className="outline-btn" onClick={()=>setDesignEditing(e)}><Paintbrush size={15}/>Design bearbeiten</button>}
              <button className="outline-btn" onClick={()=>setEditing(e)}>Bearbeiten <ChevronRight size={15}/></button>
              {kit && <button className="text-btn" onClick={()=>onOpenKit(kit)}>Bausatz öffnen</button>}
              {e.url && <a className="text-btn" href={e.url} target="_blank" rel="noopener noreferrer">{e.category==="wish" ? "Angebot öffnen" : "Quelle öffnen"}</a>}
              {e.category==="wish" && e.status!=="Übernommen" && <button className="text-btn" onClick={()=>onCreateKit({
                kind:"kit",name:e.name,manufacturer:e.maker || "",number:"",scale:e.scale || "",status:"Ungebaut",shelfId:"",
                progress:0,notes:e.notes || "",image:e.image || "",price:e.cost || ""
              })}>In Sammlung übernehmen</button>}
            </div>
          </div>
        </article>;
      })}</div> : <div className="empty"><ClipboardList size={25}/>Noch keine passenden Einträge vorhanden.</div>}
    {editing && <EntryEditor key={editing==="new" ? "new" : editing.id} category={section} entry={editing==="new" ? undefined : editing}
      kits={kits} paints={paints} onClose={()=>setEditing(null)}
      onSaved={e=>setEntries(prev=>[e,...prev.filter(p=>p.id!==e.id)])}
      onRemoved={id=>setEntries(prev=>prev.filter(e=>e.id!==id))}/>}
    {designEditing && <VehicleDesigner key={designEditing==="new" ? "new" : designEditing.id}
      entry={designEditing==="new" ? undefined : designEditing} kits={kits} paints={paints} savedDesigns={entries}
      onClose={()=>setDesignEditing(null)} onSaved={e=>setEntries(prev=>[e,...prev.filter(p=>p.id!==e.id)])}/>}
  </>;
}

export function CollectionStatistics({kits}:{kits:Kit[]}) {
  function counts(values:string[]) {
    const map=new Map<string,number>();
    for(const v of values) map.set(v || "Offen",(map.get(v || "Offen") || 0)+1);
    return [...map.entries()].sort((a,b)=>b[1]-a[1]);
  }
  const groups=[
    {title:"Hersteller",values:counts(kits.map(k=>k.manufacturer))},
    {title:"Maßstäbe",values:counts(kits.map(k=>k.scale))},
    {title:"Baustatus",values:counts(kits.map(k=>k.status))}
  ];
  const total=kits.reduce((n,k)=>n+kitCosts(k).total,0);
  const missing=kits.reduce((n,k)=>n+kitCosts(k).missing,0);
  return <>
    <div className="page-head"><div><div className="eyebrow muted-eyebrow">SAMMLUNG</div><h1>Statistik</h1><p>Deine Sammlung auf einen Blick.</p></div></div>
    <div className="cost-total"><Paintbrush size={20}/><span>{kits.length} Bausätze</span><strong>{formatEuro(total)}</strong><small>Erfasste Kosten{missing ? " · "+missing+" Preise offen" : ""}</small></div>
    <div className="atelier-grid">{groups.map(g=><section className="atelier-card atelier-card-body" key={g.title}>
      <h2>{g.title}</h2>{g.values.length ? g.values.map(([name,count])=><div className="stat-bar-row" key={name}>
        <div><span>{name}</span><strong>{count}</strong></div><div className="track"><i style={{width:100*count/Math.max(1,kits.length)+"%"}}/></div>
      </div>) : <p>Keine Daten vorhanden.</p>}
    </section>)}</div>
  </>;
}
