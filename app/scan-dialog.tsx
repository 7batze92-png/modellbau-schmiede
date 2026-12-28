"use client";
import { assetUrl } from "@/lib/workspace-store";
import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, Database, ExternalLink, ImagePlus, LoaderCircle, ScanLine, X } from "lucide-react";
import type { Worker } from "tesseract.js";
import type { Kit } from "@/lib/workshop";
import { findCandidates, suggestKit } from "@/lib/recognition";
import { scanReferences, type ScanReference, type ScanDetails } from "@/lib/scan-reference";
import { manufacturerReferences } from "@/lib/scan-manufacturer";
import ScanReferenceManager from "@/app/scan-reference-manager";

export type KitDraft = Omit<Kit,"id"|"version">;
type Props = { kits: Kit[]; onClose: () => void; onDraft: (draft: KitDraft) => void };

async function prepare(file: File) {
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1.5, 2600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * ratio); canvas.height = Math.round(bitmap.height * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Bildverarbeitung nicht verfügbar.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  type Detector = { detect:(image:ImageBitmap)=>Promise<{rawValue:string}[]> };
  const DetectorClass=(window as unknown as {BarcodeDetector?:new()=>Detector}).BarcodeDetector;
  let barcode="";
  if(DetectorClass) {
    try { barcode=(await new DetectorClass().detect(bitmap)).map(x=>x.rawValue).find(x=>/^\d{12,13}$/.test(x)) || ""; } catch { /* Optional browser support. */ }
  }
  bitmap.close();
  const scan = canvas.toDataURL("image/jpeg", .92);
  const preview = document.createElement("canvas");
  const small = Math.min(1, 1000 / Math.max(canvas.width, canvas.height));
  preview.width = Math.round(canvas.width * small); preview.height = Math.round(canvas.height * small);
  preview.getContext("2d")?.drawImage(canvas,0,0,preview.width,preview.height);
  let image = preview.toDataURL("image/jpeg",.8);
  if (image.length > 640000) image = preview.toDataURL("image/jpeg",.55);
  if (image.length > 640000) throw new Error("Das Foto ist zu groß.");
  // Stretch the luminance range to make light and dark box lettering easier to read.
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height), data=pixels.data;
  const hist=new Uint32Array(256);
  for(let i=0;i<data.length;i+=4) hist[Math.round(.299*data[i]+.587*data[i+1]+.114*data[i+2])]++;
  const count=canvas.width*canvas.height, cutoff=count*.02;
  let low=0, high=255, sum=0;
  while(low<255 && sum+hist[low]<cutoff) sum+=hist[low++];
  sum=0;while(high>low && sum+hist[high]<cutoff) sum+=hist[high--];
  if(high-low<32) {low=0;high=255;}
  for(let i=0;i<data.length;i+=4) {
    const gray=Math.max(0,Math.min(255,Math.round((.299*data[i]+.587*data[i+1]+.114*data[i+2]-low)*255/(high-low))));
    data[i]=data[i+1]=data[i+2]=gray;
  }
  ctx.putImageData(pixels,0,0);
  return { scan, image, contrast:canvas.toDataURL("image/png"), barcode };
}

export default function ScanDialog({ kits, onClose, onDraft }: Props) {
  const [image, setImage] = useState("");
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<"choose"|"reading"|"review">("choose");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [showText, setShowText] = useState(false);
  const [references,setReferences]=useState<ScanReference[]>([]);
  const [manage,setManage]=useState(false);
  const [barcode,setBarcode]=useState("");
  const [picked,setPicked]=useState<ScanDetails|null>(null);
  const [lookup,setLookup]=useState<string|null>(null);
  useEffect(()=>{void scanReferences().then(setReferences).catch(()=>setError("Scan-Datenbank konnte nicht geladen werden."));},[manage]);
  const worker = useRef<Worker | null>(null);
  const cancelled = useRef(false);
  const choose = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const detailPhoto = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    cancelled.current = false;
    const old = document.body.style.overflow; document.body.style.overflow = "hidden";
    dialog.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown",key);
    return () => {
      cancelled.current = true;
      if (worker.current) { void worker.current.terminate(); worker.current = null; }
      document.body.style.overflow = old; window.removeEventListener("keydown",key);
    };
  }, [onClose]);
  async function read(file?: File, supplement=false) {
    if (!file) return;
    const previousText=supplement ? text : "";
    const previousBarcode=supplement ? barcode : "";
    setError(""); setText(previousText); setBarcode(previousBarcode); setPicked(null); setLookup(null); setProgress(0); setPhase("reading");
    let local: Worker | null = null;
    let preparedImage = supplement ? image : "";
    try {
      const prepared = await prepare(file);
      if (cancelled.current) return;
      preparedImage = supplement ? image : prepared.image;
      if(!supplement) setImage(prepared.image);
      setBarcode(prepared.barcode || previousBarcode);
      const { createWorker } = await import("tesseract.js");
      local = await createWorker("deu+eng", 1, {
        workerPath: assetUrl("/ocr/worker.min.js"),
        corePath: assetUrl("/ocr/tesseract-core-lstm.wasm.js"),
        langPath: assetUrl("/ocr"),
        workerBlobURL: false,
        cacheMethod: "none",
        logger: m => { if (!cancelled.current && m.status === "recognizing text") setProgress(Math.round(m.progress * 100)); },
        errorHandler: () => {}
      });
      if (cancelled.current) { await local.terminate(); return; }
      worker.current = local;
      const { PSM } = await import("tesseract.js");
      await local.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
      const result = await local.recognize(prepared.contrast);
      if (cancelled.current) return;
      let recognized=result.data.text;
      if(result.data.confidence<75 || !suggestKit(recognized,[...references,...manufacturerReferences,...kits],prepared.barcode || previousBarcode).matchName) {
        try {
          await local.setParameters({tessedit_pageseg_mode:PSM.AUTO});
          const second=await local.recognize(prepared.scan);
          if(cancelled.current) return;
          if(second.data.confidence>result.data.confidence) recognized=second.data.text;
          // Keep identifiers detected in either pass for matching.
          const other=recognized===result.data.text ? second.data.text : result.data.text;
          recognized=recognized+"\n"+other;
        } catch { if(cancelled.current) return; }
      }
      setText([previousText,recognized].filter(Boolean).join("\n"));
      if (!recognized.trim()) setError("Kein Text erkannt. Du kannst die Angaben trotzdem manuell ergänzen.");
      setPhase("review");
    } catch {
      if (!cancelled.current) {
        setError(preparedImage ? "Texterkennung fehlgeschlagen. Angaben können manuell ergänzt werden." : "Fotoformat konnte nicht verarbeitet werden. Bitte JPG oder PNG wählen.");
        setPhase(preparedImage ? "review" : "choose");
      }
    } finally {
      if (local) { await local.terminate().catch(() => {}); if (worker.current === local) worker.current = null; }
    }
  }
  const known=useMemo(()=>[...references,...manufacturerReferences,...kits],[references,kits]);
  const suggestion = picked ? {...picked,matchName:picked.name} : suggestKit(text,known,barcode);
  const candidates=useMemo(()=>phase==="review" ? findCandidates(text,known,barcode) : [],[phase,text,known,barcode]);
  const search=lookup ?? [suggestion.manufacturer,suggestion.number || suggestion.jan || suggestion.name].filter(Boolean).join(" ");
  function draft() {
    onDraft({ kind: "kit", name: suggestion.name, manufacturer: suggestion.manufacturer,
      number: suggestion.number, numberLabel:suggestion.numberLabel, jan:suggestion.jan, scale: suggestion.scale || "", status: "Ungebaut",
      shelfId: "", progress: 0, notes: "", image, price: "" });
  }
  return <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dialog scan-dialog" role="dialog" aria-modal="true" aria-labelledby="scan-title" tabIndex={-1} ref={dialog}>
      <div className="dialog-head"><div><div className="eyebrow">FOTO-ERFASSUNG</div><h2 id="scan-title">Bausatz scannen</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label="Scan schließen"><X size={20}/></button></div>
      <p className="scan-description">Fotografiere die gut lesbare Vorderseite oder Stirnseite eines Kartons. Hersteller, Modell, Artikelnummer und Maßstab werden als Vorschläge erkannt.</p>
      <input ref={choose} className="hidden-input" type="file" accept="image/*" onChange={e => { void read(e.target.files?.[0]); e.target.value = ""; }}/>
      <input ref={camera} className="hidden-input" type="file" accept="image/*" capture="environment" onChange={e => { void read(e.target.files?.[0]); e.target.value = ""; }}/>
      <input ref={detailPhoto} className="hidden-input" type="file" accept="image/*" onChange={e=>{void read(e.target.files?.[0],true);e.target.value="";}}/>
      {manage ? <ScanReferenceManager onClose={()=>setManage(false)}/> : <>
      {phase === "choose" && <div className="scan-drop"><ScanLine size={38} strokeWidth={1.4}/><strong>Foto auswählen</strong><span>Ein Karton pro Scan liefert die besten Ergebnisse.</span></div>}
      {image && phase !== "choose" && <div className="scan-photo"><img src={image} alt="Ausgewählter Bausatzkarton"/></div>}
      {phase === "reading" && <div className="scan-progress" role="status"><LoaderCircle className="spin" size={18}/><span>Beschriftung wird gelesen{progress ? " · " + progress + "%" : " …"}</span><div className="track"><i style={{width:progress + "%"}}/></div></div>}
      {phase === "review" && <>
        <div className="scan-suggestions"><strong>Erkannte Vorschläge</strong>
          <div><span>Modell</span><b>{suggestion.name || "Offen"}</b></div>
          <div><span>Hersteller</span><b>{suggestion.manufacturer || "Offen"}</b></div>
          <div><span>Artikelnummer</span><b>{suggestion.number || "Offen"}</b></div>
          <div><span>Maßstab</span><b>{suggestion.scale || "Offen"}</b></div>
          {suggestion.jan && <div><span>Barcode / JAN</span><b>{suggestion.jan}</b></div>}
          {suggestion.matchName && <small>Abgleich mit deiner privaten Scan-Datenbank oder Sammlung</small>}
        </div>
        <button className="text-btn" onClick={() => setShowText(v => !v)}>{showText ? "Erkannten Text ausblenden" : "Erkannten Text ansehen"}</button>
        {showText && <label>Erkannten Text bei Bedarf korrigieren<textarea className="ocr-text" rows={7} value={text} onChange={e=>{setText(e.target.value);setPicked(null);setLookup(null);}}/></label>}
        {!!candidates.length && <div className="settings-content">
          <strong>Passende Datenbanktreffer</strong>
          <small>Auch Teilnummern und ähnliche Modellnamen werden berücksichtigt. Bitte die Variante prüfen.</small>
          {candidates.map(({kit,reason},i)=><div className="accessory-row" key={kit.manufacturer+kit.number+kit.jan+kit.name+i}>
            <strong>{kit.name}</strong><p>{[kit.manufacturer,kit.number && "Nr. "+kit.number,kit.jan && "JAN "+kit.jan,kit.scale,reason].filter(Boolean).join(" · ")}</p>
            <button type="button" className="secondary-btn" onClick={()=>{setPicked(kit);setLookup(null);}}><Check size={16}/>Diesen Treffer wählen</button>
          </div>)}
        </div>}
        <div className="settings-content">
          <label>Bei Scalemates suchen<input value={search} onChange={e=>setLookup(e.target.value)} placeholder="Hersteller, Nummer oder Modell"/></label>
          {search.trim() && <a className="secondary-btn" href={"https://www.scalemates.com/search.php?q="+encodeURIComponent(search.trim())} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/>Suche bei Scalemates öffnen</a>}
          <small>Der Suchtext wird beim Öffnen an Scalemates übergeben. Das Foto bleibt im Browser.</small>
        </div>
        <p className="scan-hint">Bitte prüfe die Angaben im nächsten Schritt. Du kannst sie vor dem Speichern ändern.</p>
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="scan-actions">
        {phase !== "reading" && <><button className="secondary-btn" onClick={() => camera.current?.click()}><Camera size={17}/>Kamera</button>
          <button className="secondary-btn" onClick={() => choose.current?.click()}><ImagePlus size={17}/>Foto wählen</button></>}
        {phase === "review" && <button className="primary-btn" onClick={draft}><Check size={17}/>Angaben prüfen</button>}
        {phase === "review" && <button className="secondary-btn" onClick={()=>detailPhoto.current?.click()}><ImagePlus size={17}/>Nummer/Barcode nachscannen</button>}
        {phase === "reading" && <button className="secondary-btn" onClick={onClose}>Abbrechen</button>}
        {phase === "choose" && <button className="secondary-btn" onClick={()=>setManage(true)}><Database size={17}/>Scan-Datenbank ({references.length})</button>}
      </div>
      <p className="scan-hint">Die Texterkennung läuft im Browser. Fotografiere möglichst scharf, gerade und ohne Spiegelungen. Das Foto wird erst beim Speichern abgelegt.</p>
      </>}
    </div>
  </div>;
}

