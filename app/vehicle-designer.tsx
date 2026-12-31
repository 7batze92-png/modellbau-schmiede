"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, ImagePlus, Paintbrush, Plus, Trash2, Undo2, X } from "lucide-react";
import type { AtelierEntry, DesignPoint, DesignRegion, VehicleDesign } from "@/lib/atelier";
import type { Kit } from "@/lib/workshop";
import { paintCatalog } from "@/lib/paint-catalog";
import { workshopFetch } from "@/lib/workspace-store";
import { VehiclePreview } from "@/app/vehicle-preview";
import { matchVehicleView } from "@/lib/vehicle-views";
import { suggestedRegions, suggestedViewport } from "@/lib/vehicle-outlines";
import type { VehicleView } from "@/lib/vehicle-views";
import { assetUrl } from "@/lib/workspace-store";

async function photoData(file:File):Promise<string> {
  const bitmap=await createImageBitmap(file);
  try {
    const canvas=document.createElement("canvas");canvas.width=1000;canvas.height=450;
    const ctx=canvas.getContext("2d");if(!ctx) throw new Error("Bild konnte nicht verarbeitet werden.");
    ctx.fillStyle="#192737";ctx.fillRect(0,0,1000,450);
    const scale=Math.min(1000/bitmap.width,450/bitmap.height);
    const w=bitmap.width*scale,h=bitmap.height*scale;
    ctx.drawImage(bitmap,(1000-w)/2,(450-h)/2,w,h);
    return canvas.toDataURL("image/jpeg",.78);
  } finally {bitmap.close();}
}
export default function VehicleDesigner({entry,kits,paints,savedDesigns,onClose,onSaved}:{
  entry?:AtelierEntry;kits:Kit[];paints:AtelierEntry[];savedDesigns:AtelierEntry[];onClose:()=>void;onSaved:(e:AtelierEntry)=>void;
}) {
  const [name,setName]=useState(entry?.name || "");
  const [kitId,setKitId]=useState(entry?.kitId || "");
  const [design,setDesign]=useState<VehicleDesign>(entry?.vehicleDesign || {background:"photo",regions:[]});
  const firstRegion=entry?.vehicleDesign?.regions[0];
  const [selected,setSelected]=useState(firstRegion?.id || (entry?.vehicleDesign?.background==="photo" ? "" : "body"));
  const [drawing,setDrawing]=useState(false);
  const [points,setPoints]=useState<DesignPoint[]>([]);
  const [regionName,setRegionName]=useState("");
  const [color,setColor]=useState(firstRegion?.color || "#2878c8");
  const [colorLabel,setColorLabel]=useState(firstRegion?.paintLabel || "Eigene Farbe");
  const [paintId,setPaintId]=useState(firstRegion?.paintId || "");
  const [paletteChoice,setPaletteChoice]=useState(firstRegion?.paintId || "");
  const [catalogQuery,setCatalogQuery]=useState("");
  const [showCatalog,setShowCatalog]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [resetPhoto,setResetPhoto]=useState(false);
  const [pendingPhoto,setPendingPhoto]=useState<File|null>(null);
  const [pendingKit,setPendingKit]=useState<string|null>(null);
  const [pendingImage,setPendingImage]=useState<{photo:string;label:string}|null>(null);
  const [imageFailed,setImageFailed]=useState(false);
  const selectedKit=kits.find(k=>k.id===kitId);
  const matchedView=selectedKit && matchVehicleView(selectedKit);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape" && !busy) onClose();};
    window.addEventListener("keydown",key);return ()=>window.removeEventListener("keydown",key);
  },[busy,onClose]);
  const catalogMatches=useMemo(()=>{
    const q=catalogQuery.toLowerCase().replace(/\s/g,"");
    return paintCatalog.filter(p=>[p.maker,p.series,p.code,p.name].join("").toLowerCase().replace(/\s/g,"").includes(q)).slice(0,60);
  },[catalogQuery]);
  const region=design.regions.find(r=>r.id===selected);
  function replaceView(next:VehicleDesign) {
    setDesign(next);setSelected(next.regions[0]?.id || "");setDrawing(false);setPoints([]);setRegionName("");
    setColor("#2878c8");setColorLabel("Eigene Farbe");setPaintId("");setPaletteChoice("");setImageFailed(false);setError("");
    setResetPhoto(false);setPendingImage(null);
  }
  function loadManufacturerView(view:VehicleView) {
    replaceView({background:"photo",photo:view.image,source:view.source,viewLabel:"Herstelleransicht · "+view.name,
      regions:suggestedRegions(view),viewport:suggestedViewport(view)});
  }
  function loadKit(id:string) {
    const kit=kits.find(k=>k.id===id);
    const saved=savedDesigns.find(e=>e.id!==entry?.id && e.kitId===id && e.vehicleDesign?.background==="photo" && e.vehicleDesign.photo);
    const view=kit && matchVehicleView(kit);
    setKitId(id);setPendingKit(null);
    if(saved?.vehicleDesign?.photo) {
      const previous=saved.vehicleDesign;
      replaceView({...previous,viewLabel:previous.viewLabel || "Gespeichertes Fahrzeugfoto",
        regions:previous.regions.map(r=>({...r,active:false,color:"#2878c8",paintId:undefined,paintLabel:undefined}))});
    }
    else if(view) loadManufacturerView(view);
    else replaceView({background:"photo",regions:[]});
  }
  function requestKit(id:string) {
    if(id===kitId) return;
    if(design.regions.length || design.photo || design.background==="template") setPendingKit(id);
    else loadKit(id);
  }
  function loadExistingImage(photo:string,label:string) {
    replaceView({background:"photo",photo,viewLabel:label,regions:[]});setPendingImage(null);
  }
  function chooseRegion(id:string) {
    if(drawing) return;
    const r=design.regions.find(x=>x.id===id);if(!r) return;
    setSelected(id);setColor(r.color);setColorLabel(r.paintLabel || "Eigene Farbe");setPaintId(r.paintId || "");
    setPaletteChoice(r.paintId || "");
  }
  function applyColor() {
    if(!region) return;
    setDesign(prev=>({...prev,regions:prev.regions.map(r=>
      r.id===selected || (prev.background==="template" && selected==="body" && r.color===region.color && r.paintId===region.paintId)
        ? {...r,color,active:true,paintId:paintId || undefined,paintLabel:colorLabel} : r)}));
  }
  function choosePaint(id:string) {
    setPaletteChoice(id);const p=paints.find(x=>x.id===id);if(!p) return;
    setColor(/^#[0-9a-f]{6}$/i.test(p.color || "") ? p.color! : "#808080");
    setColorLabel([p.maker,p.series,p.code,p.name].filter(Boolean).join(" "));setPaintId(p.id);
  }
  async function upload(file?:File) {
    if(!file) return;
    setBusy(true);setError("");
    try {
      const photo=await photoData(file);
      replaceView({background:"photo",photo,viewLabel:"Eigenes Fahrzeugfoto",regions:[]});setPendingPhoto(null);
    } catch {setError("Bild konnte nicht verarbeitet werden. Bitte JPG oder PNG wählen.");}
    finally {setBusy(false);}
  }
  function finishRegion() {
    if(points.length<3 || !regionName.trim()) return;
    const id=crypto.randomUUID();
    const r:DesignRegion={id,name:regionName.trim(),color,paintId:paintId || undefined,paintLabel:colorLabel,points};
    setDesign(prev=>({...prev,regions:[...prev.regions,r]}));setSelected(id);setDrawing(false);setPoints([]);setRegionName("");
  }
  async function save(e:React.FormEvent) {
    e.preventDefault();setError("");
    if(!name.trim() || !kitId) {setError("Bitte einen Namen und einen Bausatz wählen.");return;}
    if(design.background!=="photo" || !design.photo || imageFailed) {setError("Bitte eine passende Fahrzeugansicht laden.");return;}
    if(drawing) {setError("Bitte die begonnene Fläche abschließen oder verwerfen.");return;}
    setBusy(true);
    try {
      const draft={...entry,kind:"entry",category:"paintPlan",name:name.trim(),kitId,status:entry?.status || "Geplant",
        surface:"Fahrzeugdesign",vehicleDesign:design};
      const response=await workshopFetch("/api/workshop/entries",{method:entry?"PUT":"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(entry ? {id:entry.id,version:entry.version,entry:draft} : draft)});
      const result=await response.json() as {entry?:AtelierEntry;error?:string};
      if(!response.ok || !result.entry) throw new Error(result.error || "Design konnte nicht gespeichert werden.");
      onSaved(result.entry);onClose();
    } catch(e) {setError((e as Error).message);} finally {setBusy(false);}
  }
  return <div className="overlay"><div className="dialog vehicle-dialog" role="dialog" aria-modal="true" aria-labelledby="vehicle-title">
    <div className="dialog-head"><div><div className="eyebrow">LACKIERPLAN</div><h2 id="vehicle-title">{entry?"Fahrzeugdesign bearbeiten":"Fahrzeug gestalten"}</h2></div>
      <button className="icon-btn" onClick={onClose} disabled={busy} aria-label="Schließen"><X size={20}/></button></div>
    <form onSubmit={save}>
      <div className="form-grid">
        <label>Designname<input required maxLength={150} value={name} onChange={e=>setName(e.target.value)} placeholder="z. B. Blau mit schwarzem Dach"/></label>
        <label>Bausatz<select required value={kitId} onChange={e=>requestKit(e.target.value)}>
          <option value="">Bausatz auswählen</option>{kits.map(k=><option key={k.id} value={k.id}>{k.name} · {k.manufacturer} · {k.scale}</option>)}
        </select></label>
      </div>
      {!kits.length && <p className="section-description">Bitte zuerst einen Bausatz in deiner Sammlung anlegen.</p>}
      {pendingKit!==null && <div className="vehicle-warning"><p>Beim Bausatzwechsel wird die aktuelle Ansicht samt Flächen im Entwurf ersetzt.</p>
        <button type="button" className="secondary-btn" onClick={()=>setPendingKit(null)}>Abbrechen</button>
        <button type="button" className="secondary-btn" onClick={()=>loadKit(pendingKit)}>Bausatz wechseln</button></div>}
      {design.photo && !imageFailed && <div className="vehicle-stage"><VehiclePreview design={design} selected={selected} onImageError={()=>setImageFailed(true)}
        onSelect={drawing?undefined:chooseRegion} onPoint={drawing?p=>setPoints(prev=>prev.length<300 ? [...prev,p] : prev):undefined} points={points}/></div>}
      {design.background==="template" && <p className="vehicle-warning">Dieser ältere Entwurf verwendet eine allgemeine Vorlage. Lade eine passende Ansicht zum Bausatz.</p>}
      {imageFailed && <p className="error" role="alert">Die Fahrzeugansicht konnte nicht geladen werden. Bitte ein eigenes Foto wählen.</p>}
      {design.viewLabel && <p className="section-description">{design.viewLabel}
        {design.source && <> · <a href={design.source} target="_blank" rel="noopener noreferrer">Herstellerquelle öffnen</a></>}</p>}
      {design.source && <small>Das Bild wird vom Hersteller geladen und benötigt gegebenenfalls eine Internetverbindung.</small>}
      {kitId && !design.photo && design.background!=="template" && <p className="section-description">
        Für diesen Bausatz liegt keine eindeutig zugeordnete Ansicht vor. Lade ein Foto oder eine Zeichnung des Fahrzeugs hoch.
      </p>}
      <div className="vehicle-tools">
        <label className="upload-label reference-upload"><ImagePlus size={16}/>Eigenes Fahrzeugfoto
          <input type="file" accept="image/*" disabled={busy || !kitId} onChange={e=>{const f=e.target.files?.[0];e.target.value="";
            if(f && design.regions.length) setPendingPhoto(f); else if(f) void upload(f);}}/>
        </label>
        {matchedView && <button type="button" className="secondary-btn" onClick={()=>setResetPhoto(true)}>Herstelleransicht laden</button>}
      </div>
      {pendingPhoto && <div className="vehicle-warning"><p>Das neue Foto ersetzt die bisherigen Flächen im Entwurf.</p>
        <button type="button" className="secondary-btn" onClick={()=>setPendingPhoto(null)}>Abbrechen</button>
        <button type="button" className="secondary-btn" disabled={busy} onClick={()=>void upload(pendingPhoto)}>Foto laden</button></div>}
      {resetPhoto && matchedView && <div className="vehicle-warning"><p>Aktuelle Ansicht und Flächen durch die Herstelleransicht ersetzen?</p>
        <button type="button" className="secondary-btn" onClick={()=>setResetPhoto(false)}>Abbrechen</button>
        <button type="button" className="secondary-btn" onClick={()=>loadManufacturerView(matchedView)}>Ansicht laden</button></div>}
      {selectedKit && [selectedKit.image,...(selectedKit.referenceImages || [])].some(Boolean) && <section className="vehicle-palette">
        <h3>Gespeicherte Bausatzbilder</h3><small>Wähle nur ein Bild, auf dem das Fahrzeug gut zu sehen ist.</small>
        <div className="vehicle-image-options">{[{src:selectedKit.image,label:"Bausatzfoto"},
          ...(selectedKit.referenceImages || []).map((src,i)=>({src,label:"Referenzbild "+(i+1)}))].filter(x=>x.src).map(({src,label},i)=>
          <button type="button" className="outline-btn" key={i} onClick={()=>{
            const image={photo:assetUrl(src),label};
            if(design.photo || design.regions.length || design.background==="template") setPendingImage(image);
            else loadExistingImage(image.photo,image.label);
          }}><img src={assetUrl(src)} alt=""/>{label}</button>)}</div>
      </section>}
      {pendingImage && <div className="vehicle-warning"><p>Aktuelle Ansicht und Flächen im Entwurf ersetzen?</p>
        <button type="button" className="secondary-btn" onClick={()=>setPendingImage(null)}>Abbrechen</button>
        <button type="button" className="secondary-btn" onClick={()=>loadExistingImage(pendingImage.photo,pendingImage.label)}>Bild verwenden</button></div>}
      {design.photo && !imageFailed && <p className="section-description">{design.regions.some(r=>r.active===false)
        ? "Vorgeschlagene Flächen sind Näherungen. Wähle eine Fläche und wende eine Farbe an."
        : "Zeichne Lackierflächen durch Antippen der Eckpunkte ein und schließe jede Fläche ab."}</p>}
      {design.background==="photo" && design.photo && !imageFailed && <label>Farbstärke auf dem Foto
        <input type="range" min=".15" max=".95" step=".05" value={design.opacity ?? .65}
          onChange={e=>setDesign(d=>({...d,opacity:Number(e.target.value)}))}/></label>}
      {design.background==="photo" && design.photo && !imageFailed && (drawing ? <div className="vehicle-tools">
        <label>Flächenname<input value={regionName} onChange={e=>setRegionName(e.target.value)} maxLength={100} placeholder="z. B. Motorhaube"/></label>
        <button type="button" className="secondary-btn" onClick={()=>setPoints(p=>p.slice(0,-1))} disabled={!points.length}><Undo2 size={16}/>Punkt zurück</button>
        <button type="button" className="primary-btn" disabled={points.length<3 || !regionName.trim()} onClick={finishRegion}>Fläche abschließen</button>
        <button type="button" className="secondary-btn" onClick={()=>{setDrawing(false);setPoints([]);}}>Verwerfen</button>
      </div> : <button type="button" className="secondary-btn" disabled={design.regions.length>=100} onClick={()=>{setDrawing(true);setPoints([]);setRegionName("");}}><Plus size={16}/>Fläche einzeichnen</button>)}
      {!drawing && design.photo && !imageFailed && design.background==="photo" && <>
        <label>Fläche auswählen<select value={selected} onChange={e=>chooseRegion(e.target.value)}>
          <option value="">Fläche auswählen</option>{design.regions.map(r=><option key={r.id} value={r.id}>{r.name}{r.active===false?" · Vorschlag":""}</option>)}
        </select></label>
        {region && <section className="vehicle-palette">
          <h3><Paintbrush size={17}/>Farbe für {region.name}</h3>
          <label>Meine Farbdatenbank<select value={paletteChoice} onChange={e=>choosePaint(e.target.value)}>
            <option value="">Farbe wählen</option>{paints.map(p=><option key={p.id} value={p.id}>{[p.maker,p.series,p.code,p.name].filter(Boolean).join(" · ")}</option>)}
          </select></label>
          {!paints.length && <small>Deine Farbdatenbank enthält noch keine Farben.</small>}
          <button type="button" className="text-btn" onClick={()=>setShowCatalog(v=>!v)}>{showCatalog?"Herstellerkatalog schließen":"Zusätzliche Herstellerfarbe wählen"}</button>
          {showCatalog && <>
            <label>Herstellerfarben suchen<input type="search" value={catalogQuery} onChange={e=>setCatalogQuery(e.target.value)} placeholder="Nummer oder Name"/></label>
            <label>Herstellerkatalog<select value="" onChange={e=>{
              const p=catalogMatches[Number(e.target.value)];if(!p) return;
              setColor(p.color);setColorLabel([p.maker,p.series,p.code,p.name].join(" "));setPaintId("");setPaletteChoice("");setShowCatalog(false);
            }}><option value="">Farbe wählen</option>{catalogMatches.map((p,i)=><option key={p.series+p.code} value={i}>{p.maker} {p.series} {p.code} · {p.name}</option>)}</select></label>
            <small>Maximal 60 Treffer. Bei Bedarf die Suche eingrenzen.</small>
          </>}
          <div className="form-grid">
            <label>Farbmuster<input type="color" value={color} onChange={e=>{setColor(e.target.value);setPaintId("");setPaletteChoice("");setColorLabel("Eigene Farbe");}}/></label>
            <label>Farbbezeichnung<input maxLength={150} value={colorLabel} onChange={e=>setColorLabel(e.target.value)}/></label>
          </div>
          <div className="vehicle-tools"><button type="button" className="primary-btn" onClick={applyColor}><Check size={16}/>Farbe auf Fläche anwenden</button>
            {region.active!==false && <button type="button" className="secondary-btn" onClick={()=>
              setDesign(d=>({...d,regions:d.regions.map(r=>r.id===selected ? {...r,active:false} : r)}))}>Farbe zurücksetzen</button>}
            {design.background==="photo" && <button type="button" className="danger-btn" onClick={()=>{
              setDesign(d=>({...d,regions:d.regions.filter(r=>r.id!==selected)}));setSelected("");
            }}><Trash2 size={16}/>Fläche entfernen</button>}</div>
        </section>}
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions"><span className="spacer"/><button type="button" className="secondary-btn" disabled={busy} onClick={onClose}>Abbrechen</button>
        <button type="submit" className="primary-btn" disabled={busy}><Check size={16}/>Design speichern</button></div>
    </form>
  </div></div>;
}
