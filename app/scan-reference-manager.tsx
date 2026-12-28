"use client";
import { useEffect, useState } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteScanReference, saveScanReference, scanReferences, type ScanReference } from "@/lib/scan-reference";
import { manufacturerReferences } from "@/lib/scan-manufacturer";

const blank=()=>({name:"",manufacturer:"",number:"",scale:"",jan:""});
export default function ScanReferenceManager({onClose}:{onClose:()=>void}) {
  const [refs,setRefs]=useState<ScanReference[]>([]);
  const [form,setForm]=useState<ReturnType<typeof blank>|null>(null);
  const [id,setId]=useState<string|undefined>();
  const [error,setError]=useState("");
  const [query,setQuery]=useState("");
  const [removeId,setRemoveId]=useState("");
  const reload=()=>scanReferences().then(setRefs);
  useEffect(()=>{void reload().catch(()=>setError("Scan-Datenbank konnte nicht geladen werden."));},[]);
  async function save(e:React.FormEvent) {
    e.preventDefault();setError("");
    if(form) try {await saveScanReference(form,id);await reload();setForm(null);setId(undefined);}
    catch(e){setError((e as Error).message);}
  }
  async function remove() {
    try {await deleteScanReference(removeId);setRemoveId("");await reload();}
    catch(e){setError((e as Error).message);}
  }
  const update=(key:keyof ReturnType<typeof blank>,value:string)=>setForm(f=>f ? {...f,[key]:value} : f);
  return <section className="settings-content">
    <h3>Private Scan-Datenbank</h3>
    <p>Hier bestätigte Bausatzdaten helfen bei späteren Scans. Einträge werden mit deinem Geräteabgleich gesichert.</p>
    {form ? <form onSubmit={save}>
      <label>Modellname<input required maxLength={150} value={form.name} onChange={e=>update("name",e.target.value)}/></label>
      <label>Hersteller<input required maxLength={100} value={form.manufacturer} onChange={e=>update("manufacturer",e.target.value)}/></label>
      <label>Artikelnummer<input maxLength={40} value={form.number} onChange={e=>update("number",e.target.value)}/></label>
      <label>JAN / Barcode<input inputMode="numeric" maxLength={13} value={form.jan} onChange={e=>update("jan",e.target.value)}/></label>
      <label>Maßstab<select value={form.scale} onChange={e=>update("scale",e.target.value)}>
        <option value="">Offen</option>{["1:24","1:12","1:8"].map(s=><option key={s}>{s}</option>)}
      </select></label>
      <div className="scan-actions"><button className="primary-btn"><Check size={16}/>Speichern</button>
        <button type="button" className="secondary-btn" onClick={()=>setForm(null)}>Abbrechen</button></div>
    </form> : <>
      <button className="secondary-btn" onClick={()=>{setId(undefined);setForm(blank());setError("");}}><Plus size={16}/>Referenz hinzufügen</button>
      <label>Referenzen suchen<input value={query} onChange={e=>setQuery(e.target.value)}/></label>
      {!refs.length && <p>Noch keine bestätigten Referenzen.</p>}
      {refs.filter(r=>[r.name,r.manufacturer,r.number,r.jan,r.scale].join(" ").toLowerCase().includes(query.toLowerCase())).map(r=>
        <div className="accessory-row" key={r.id}>
          <strong>{r.name}</strong><p>{[r.manufacturer,r.number,r.jan,r.scale].filter(Boolean).join(" · ")}</p>
          <div className="scan-actions"><button className="secondary-btn" onClick={()=>{setId(r.id);setForm({...blank(),...r});setError("");}}><Pencil size={15}/>Bearbeiten</button>
            <button className="danger-btn" onClick={()=>setRemoveId(r.id)}><Trash2 size={15}/>Löschen</button></div>
          {removeId===r.id && <div className="scan-actions"><span>Referenz endgültig löschen?</span>
            <button className="danger-btn" onClick={()=>void remove()}>Bestätigen</button>
            <button className="secondary-btn" onClick={()=>setRemoveId("")}>Abbrechen</button></div>}
        </div>)}
      <button className="secondary-btn" onClick={onClose}>Zurück zum Scan</button>
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    {!form && <details><summary>Herstellerreferenzen zur Erkennung ({manufacturerReferences.length})</summary>
      <p>Diese Angaben stammen aus den Herstellerverzeichnissen und erscheinen nicht im Bausatzkatalog.</p>
      {manufacturerReferences.filter(r=>[r.name,r.manufacturer,r.number,r.jan].join(" ").toLowerCase().includes(query.toLowerCase())).map(r=>
        <p key={r.manufacturer+(r.number || r.jan)}>{r.manufacturer} · {r.name} · {r.number || r.jan} · <a href={r.source} target="_blank" rel="noopener noreferrer">Quelle</a></p>)}
    </details>}
  </section>;
}
