"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Box, ExternalLink, Plus, Search, X } from "lucide-react";
import { catalog, manufacturers, type CatalogItem } from "@/lib/catalog";

const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ");
const colors: Record<string,string> = { Tamiya: "tamiya", Revell: "revell", Fujimi: "fujimi", Aoshima: "aoshima" };
const ordered = (() => {
  const groups = manufacturers.map(m => catalog.filter(c => c.manufacturer === m));
  const result: CatalogItem[] = [];
  for (let i=0;i<Math.max(...groups.map(g=>g.length));i++) for (const g of groups) if (g[i]) result.push(g[i]);
  return result;
})();
export function CatalogBrowser({ onSelect, compact = false }: { onSelect: (item: CatalogItem) => void; compact?: boolean }) {
  const [maker,setMaker] = useState("Alle");
  const [query,setQuery] = useState("");
  const [scale,setScale] = useState("Alle");
  const [limit,setLimit] = useState(24);
  const scales = useMemo(() => [...new Set(catalog.map(c=>c.scale))].sort((a,b)=>Number(a.slice(2))-Number(b.slice(2))),[]);
  const matches = useMemo(() => {
    const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
    return ordered.filter(c => (maker === "Alle" || c.manufacturer === maker) &&
      (scale === "Alle" || c.scale === scale) &&
      terms.every(term => normalize([c.name,c.manufacturer,c.number,c.scale,c.series].join(" ")).includes(term)));
  },[maker,query,scale]);
  if(!catalog.length) return <div className="empty"><BookOpen size={22}/>Der Bausatzkatalog ist leer. Neue Bausätze kannst du scannen oder manuell erfassen.</div>;
  return <div className={"catalog-browser " + (compact ? "compact" : "")}>
    <div className="catalog-tools">
      <div className="search"><Search size={18}/><input aria-label="Katalog durchsuchen" placeholder="Modell, Artikelnummer oder Serie suchen" value={query} onChange={e=>{setQuery(e.target.value);setLimit(24);}}/></div>
      <div className="filter"><Box size={17}/><select aria-label="Maßstab filtern" value={scale} onChange={e=>{setScale(e.target.value);setLimit(24);}}><option value="Alle">Alle Maßstäbe</option>{scales.map(s=><option key={s}>{s}</option>)}</select></div>
    </div>
    <div className="maker-filters" aria-label="Hersteller filtern">{["Alle",...manufacturers].map(m=>
      <button key={m} className={maker===m?"active":""} aria-pressed={maker===m} onClick={()=>{setMaker(m);setLimit(24);}}>{m}<span>{m==="Alle"?catalog.length:catalog.filter(c=>c.manufacturer===m).length}</span></button>)}</div>
    <p className="result-count">{matches.length} {matches.length===1?"Bausatz":"Bausätze"} gefunden</p>
    <div className="catalog-grid">{matches.slice(0,limit).map(c=><article className="catalog-card" key={c.manufacturer+c.number}>
      <div className="catalog-card-top"><span className={"catalog-maker "+colors[c.manufacturer]}>{c.manufacturer}</span><span className="catalog-scale">{c.scale}</span></div>
      <h3>{c.name}</h3>
      <p>{c.numberLabel} {c.number}</p>
      {c.series && <p className="catalog-series">{c.series}</p>}
      <div className="catalog-card-actions"><a href={c.source} target="_blank" rel="noopener noreferrer" aria-label={"Herstellerquelle für "+c.name}>Quelle <ExternalLink size={14}/></a>
      <button className="catalog-select" onClick={()=>onSelect(c)}><Plus size={16}/>Übernehmen</button></div>
    </article>)}</div>
    {!matches.length && <div className="empty"><BookOpen size={22}/>Kein passender Bausatz gefunden. Du kannst ihn manuell hinzufügen.</div>}
    {matches.length>limit && <button className="outline-btn load-more" onClick={()=>setLimit(n=>n+24)}>Mehr anzeigen</button>}
  </div>;
}
export function CatalogDialog({ onClose, onSelect }: { onClose: () => void; onSelect: (item: CatalogItem) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const old=document.body.style.overflow; document.body.style.overflow="hidden";ref.current?.focus();
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose();};
    window.addEventListener("keydown",key);
    return ()=>{document.body.style.overflow=old;window.removeEventListener("keydown",key);};
  },[onClose]);
  return <div className="overlay catalog-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className="dialog catalog-dialog" role="dialog" aria-modal="true" aria-labelledby="catalog-title" tabIndex={-1} ref={ref}>
      <div className="dialog-head"><div><div className="eyebrow">HERSTELLER</div><h2 id="catalog-title">Bausatz auswählen</h2></div>
      <button className="icon-btn" onClick={onClose} aria-label="Katalog schließen"><X size={20}/></button></div>
      <CatalogBrowser compact onSelect={onSelect}/>
    </div>
  </div>;
}
