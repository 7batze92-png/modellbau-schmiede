"use client";
import { assetUrl } from "@/lib/workspace-store";
import { useEffect, useRef, useState } from "react";
import { Camera, Check, ImagePlus, LoaderCircle, ScanLine, X } from "lucide-react";
import type { Worker } from "tesseract.js";
import type { Kit } from "@/lib/workshop";
import { suggestKit } from "@/lib/recognition";
import { catalog } from "@/lib/catalog";

export type KitDraft = Omit<Kit,"id"|"version">;
type Props = { kits: Kit[]; onClose: () => void; onDraft: (draft: KitDraft) => void };

async function prepare(file: File) {
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * ratio); canvas.height = Math.round(bitmap.height * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Bildverarbeitung nicht verfügbar.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  const scan = canvas.toDataURL("image/jpeg", .92);
  const preview = document.createElement("canvas");
  const small = Math.min(1, 1000 / Math.max(canvas.width, canvas.height));
  preview.width = Math.round(canvas.width * small); preview.height = Math.round(canvas.height * small);
  preview.getContext("2d")?.drawImage(canvas,0,0,preview.width,preview.height);
  let image = preview.toDataURL("image/jpeg",.8);
  if (image.length > 640000) image = preview.toDataURL("image/jpeg",.55);
  if (image.length > 640000) throw new Error("Das Foto ist zu groß.");
  return { scan, image };
}

export default function ScanDialog({ kits, onClose, onDraft }: Props) {
  const [image, setImage] = useState("");
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<"choose"|"reading"|"review">("choose");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [showText, setShowText] = useState(false);
  const worker = useRef<Worker | null>(null);
  const cancelled = useRef(false);
  const choose = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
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
  async function read(file?: File) {
    if (!file) return;
    setError(""); setText(""); setProgress(0); setPhase("reading");
    let local: Worker | null = null;
    let preparedImage = "";
    try {
      const prepared = await prepare(file);
      if (cancelled.current) return;
      preparedImage = prepared.image;
      setImage(prepared.image);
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
      const result = await local.recognize(prepared.scan);
      if (cancelled.current) return;
      setText(result.data.text);
      if (!result.data.text.trim()) setError("Kein Text erkannt. Du kannst die Angaben trotzdem manuell ergänzen.");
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
  const suggestion = suggestKit(text, [...kits, ...catalog]);
  function draft() {
    onDraft({ kind: "kit", name: suggestion.name, manufacturer: suggestion.manufacturer,
      number: suggestion.number, scale: suggestion.scale || "", status: "Ungebaut",
      shelfId: "", progress: 0, notes: "", image, price: "" });
  }
  return <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dialog scan-dialog" role="dialog" aria-modal="true" aria-labelledby="scan-title" tabIndex={-1} ref={dialog}>
      <div className="dialog-head"><div><div className="eyebrow">FOTO-ERFASSUNG</div><h2 id="scan-title">Bausatz scannen</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label="Scan schließen"><X size={20}/></button></div>
      <p className="scan-description">Fotografiere die gut lesbare Vorderseite oder Stirnseite eines Kartons. Hersteller, Modell, Artikelnummer und Maßstab werden als Vorschläge erkannt.</p>
      <input ref={choose} className="hidden-input" type="file" accept="image/*" onChange={e => { void read(e.target.files?.[0]); e.target.value = ""; }}/>
      <input ref={camera} className="hidden-input" type="file" accept="image/*" capture="environment" onChange={e => { void read(e.target.files?.[0]); e.target.value = ""; }}/>
      {phase === "choose" && <div className="scan-drop"><ScanLine size={38} strokeWidth={1.4}/><strong>Foto auswählen</strong><span>Ein Karton pro Scan liefert die besten Ergebnisse.</span></div>}
      {image && phase !== "choose" && <div className="scan-photo"><img src={image} alt="Ausgewählter Bausatzkarton"/></div>}
      {phase === "reading" && <div className="scan-progress" role="status"><LoaderCircle className="spin" size={18}/><span>Beschriftung wird gelesen{progress ? " · " + progress + "%" : " …"}</span><div className="track"><i style={{width:progress + "%"}}/></div></div>}
      {phase === "review" && <>
        <div className="scan-suggestions"><strong>Erkannte Vorschläge</strong>
          <div><span>Modell</span><b>{suggestion.name || "Offen"}</b></div>
          <div><span>Hersteller</span><b>{suggestion.manufacturer || "Offen"}</b></div>
          <div><span>Artikelnummer</span><b>{suggestion.number || "Offen"}</b></div>
          <div><span>Maßstab</span><b>{suggestion.scale || "Offen"}</b></div>
        </div>
        <button className="text-btn" onClick={() => setShowText(v => !v)}>{showText ? "Erkannten Text ausblenden" : "Erkannten Text ansehen"}</button>
        {showText && <pre className="ocr-text">{text || "Kein Text erkannt."}</pre>}
        <p className="scan-hint">Bitte prüfe die Angaben im nächsten Schritt. Du kannst sie vor dem Speichern ändern.</p>
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="scan-actions">
        {phase !== "reading" && <><button className="secondary-btn" onClick={() => camera.current?.click()}><Camera size={17}/>Kamera</button>
          <button className="secondary-btn" onClick={() => choose.current?.click()}><ImagePlus size={17}/>Foto wählen</button></>}
        {phase === "review" && <button className="primary-btn" onClick={draft}><Check size={17}/>Angaben prüfen</button>}
        {phase === "reading" && <button className="secondary-btn" onClick={onClose}>Abbrechen</button>}
      </div>
      <p className="scan-hint">Die Texterkennung läuft im Browser. Das Foto wird erst beim Speichern in deiner Sammlung abgelegt.</p>
    </div>
  </div>;
}

