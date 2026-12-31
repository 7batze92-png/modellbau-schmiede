"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Plus, Search, X } from "lucide-react";
import { kitManufacturers, officialSearch, searchKits, searchLink, type SearchKit } from "@/lib/kit-search";
import { readKitReferences, type KitDetails } from "@/lib/kit-reference";
import manufacturerData from "@/lib/manufacturer-data.json";
import type { Kit } from "@/lib/workshop";

type Props={kits:Kit[];onSelect:(kit:SearchKit)=>void;onManual:(maker:string,number:string)=>void;
  initialMaker?:string;initialNumber?:string};
export function searchDetails(result:SearchKit) {
  const number=result.number || result.seriesNumber || "";
  return {name:result.name,manufacturer:result.manufacturer,number,scale:result.scale,jan:result.jan || "",
    numberLabel:result.number ? result.numberLabel || "Artikelnummer" : result.seriesNumber ? "Seriennummer" : "Artikelnummer",
    catalogSeries:result.series || "",catalogSource:result.source || ""};
}
export function KitSearch({kits,onSelect,onManual,initialMaker="Tamiya",initialNumber=""}:Props) {
  const knownMaker=kitManufacturers.find(m=>m.toLowerCase()===initialMaker.trim().toLowerCase());
  const [maker,setMaker]=useState(knownMaker || initialMaker || "Tamiya");
  const [makerChoice,setMakerChoice]=useState(knownMaker || (initialMaker ? "other" : "Tamiya"));
  const [number,setNumber]=useState(initialNumber);
  const [submitted,setSubmitted]=useState(initialNumber ? {maker:initialMaker || "Tamiya",number:initialNumber} : null);
  const [privateRefs,setPrivateRefs]=useState<KitDetails[]>([]);
  const [error,setError]=useState("");
  useEffect(()=>{void readKitReferences().then(setPrivateRefs).catch(()=>setError("Private Referenzen konnten nicht geladen werden."));},[]);
  const items=useMemo<SearchKit[]>(()=>[
    ...privateRefs,...manufacturerData as SearchKit[],
    ...kits.map(k=>({...k,source:k.catalogSource,series:k.catalogSeries}))
  ],[privateRefs,kits]);
  const matches=useMemo(()=>submitted ? searchKits(submitted.maker,submitted.number,items) : [],[submitted,items]);
  function submit(e:React.FormEvent) {
    e.preventDefault();setSubmitted({maker:maker.trim(),number:number.trim()});
  }
  const official=submitted && Object.entries(officialSearch).find(([maker])=>maker.toLowerCase()===submitted.maker.toLowerCase())?.[1];
  return <section className="settings-content kit-search">
    <p>Hersteller und Artikel-, Bausatz- oder Seriennummer eingeben. Auch Teilnummern und JAN-Barcodes sind möglich.</p>
    <form onSubmit={submit}>
      <label>Hersteller<select value={makerChoice} onChange={e=>{
        const choice=e.target.value;setMakerChoice(choice);setMaker(choice==="other" ? "" : choice);setSubmitted(null);
      }}>
        {kitManufacturers.map(m=><option key={m} value={m}>{m}</option>)}
        <option value="other">Anderer Hersteller</option>
      </select></label>
      {makerChoice==="other" && <label>Herstellername<input required value={maker} onChange={e=>{setMaker(e.target.value);setSubmitted(null);}} placeholder="Hersteller eingeben"/></label>}
      <label>Artikel- / Bausatznummer<input required maxLength={60} value={number} onChange={e=>{setNumber(e.target.value);setSubmitted(null);}} placeholder="z. B. 24324 oder 07688"/></label>
      <button className="primary-btn"><Search size={17}/>Suchen</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {submitted && <>
      <p role="status">{matches.length} Treffer in den lokalen Referenzen</p>
      <div className="catalog-grid">{matches.slice(0,40).map(({kit,exact},i)=>{
        const detail=searchDetails(kit);
        return <article className="catalog-card" key={kit.manufacturer+kit.name+kit.number+i}>
          <div className="catalog-card-top"><span className="catalog-maker">{kit.manufacturer}</span><span className="catalog-scale">{kit.scale || "Maßstab offen"}</span></div>
          <h3>{kit.name}</h3>
          {detail.number && <p>{detail.numberLabel} {detail.number}{kit.series ? " · "+kit.series : ""}</p>}
          {kit.jan && <p>JAN {kit.jan}</p>}
          <small>{exact ? "Genaue Nummer" : "Teilnummer"}</small>
          <div className="catalog-card-actions">{kit.source && <a href={kit.source} target="_blank" rel="noopener noreferrer">Quelle <ExternalLink size={14}/></a>}
            <button type="button" className="catalog-select" onClick={()=>onSelect(kit)}><Plus size={16}/>Übernehmen</button></div>
        </article>;
      })}</div>
      {matches.length>40 && <p>Bitte die Nummer weiter eingrenzen.</p>}
      {!matches.length && <p className="empty">Kein lokaler Treffer. Du kannst extern suchen oder den Bausatz manuell erfassen.</p>}
      <div className="search-actions">
        <a className="secondary-btn" href={searchLink(submitted.maker,submitted.number)} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/>Bei Scalemates suchen</a>
        {official && <a className="secondary-btn" href={official} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/>Herstellerseite</a>}
        <button type="button" className="secondary-btn" onClick={()=>onManual(submitted.maker,submitted.number)}><Plus size={16}/>Manuell erfassen</button>
      </div>
      <small>Externe Links öffnen die jeweilige Website. Der Suchtext wird nur beim Öffnen an Scalemates übergeben.</small>
    </>}
  </section>;
}
export function KitSearchDialog(props:Props & {onClose:()=>void}) {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const old=document.body.style.overflow;document.body.style.overflow="hidden";ref.current?.focus();
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape") props.onClose();};
    window.addEventListener("keydown",key);
    return ()=>{document.body.style.overflow=old;window.removeEventListener("keydown",key);};
  },[props.onClose]);
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget) props.onClose();}}>
    <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="kit-search-title" tabIndex={-1} ref={ref}>
      <div className="dialog-head"><div><div className="eyebrow">SAMMLUNG</div><h2 id="kit-search-title">Bausatznummer suchen</h2></div>
        <button className="icon-btn" onClick={props.onClose} aria-label="Suche schließen"><X size={20}/></button></div>
      <KitSearch {...props}/>
    </div>
  </div>;
}
