"use client";
import { useCallback, useEffect, useState } from "react";
import { Cloud, Download, RefreshCw, ShieldCheck, Upload, X } from "lucide-react";
import { downloadBackup, exportWorkspace, isStaticWorkshop, readWorkspace, replaceWorkspace, storeWrite, validWorkspace } from "@/lib/workspace-store";
import { configureSync, disconnectSync, recoveryWorkspace, syncConfig, synchronize, type SyncStatus } from "@/lib/workspace-sync";

export function useWorkspaceSync() {
  const [status,setStatus]=useState<SyncStatus>("off");
  const [message,setMessage]=useState("");
  const run=useCallback(async (choice?:"local"|"remote")=>{
    if(!isStaticWorkshop) return;
    try {
      if(await syncConfig()) setStatus("syncing");
      const next=await synchronize(choice);setStatus(next);
      setMessage(next==="conflict" ? "Lokaler und GitHub-Stand unterscheiden sich. Bitte einen Stand auswählen." : "");
    } catch(e) {setStatus("error");setMessage((e as Error).message);}
  },[]);
  useEffect(()=>{
    if(!isStaticWorkshop) return;
    const changed=()=>{void run();};
    const visible=()=>{if(document.visibilityState==="visible") void run();};
    void run();
    window.addEventListener("workshop-changed",changed);
    window.addEventListener("online",changed);
    document.addEventListener("visibilitychange",visible);
    const timer=window.setInterval(visible,120000);
    return ()=>{window.removeEventListener("workshop-changed",changed);window.removeEventListener("online",changed);
      document.removeEventListener("visibilitychange",visible);clearInterval(timer);};
  },[run]);
  return {status,message,run};
}

export default function WorkspaceSettings({onClose,sync}:{onClose:()=>void;sync:ReturnType<typeof useWorkspaceSync>}) {
  const [repo,setRepo]=useState("");
  const [token,setToken]=useState("");
  const [pass,setPass]=useState("");
  const [connected,setConnected]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{if(isStaticWorkshop) void syncConfig().then(c=>setConnected(c?.repo || "")).catch(()=>{});},[]);
  async function act(fn:()=>Promise<void>) {
    setBusy(true);setError("");setMessage("");
    try {await fn();} catch(e){setError((e as Error).message);} finally {setBusy(false);}
  }
  async function connect() {
    await configureSync(repo,token,pass);
    const c=await syncConfig();setConnected(c?.repo || "");setToken("");setPass("");
    await sync.run();setMessage("Verbindung eingerichtet. Bei einem vorhandenen GitHub-Stand bitte die Auswahl prüfen.");
  }
  async function importFile(file?:File) {
    if(!file) return;
    const value:unknown=JSON.parse(await file.text());
    if(!validWorkspace(value)) throw new Error("Ungültige Sicherungsdatei.");
    if(!window.confirm("Den lokalen Stand durch diese Sicherung ersetzen? Der bisherige Stand wird als Wiederherstellung gespeichert.")) return;
    await storeWrite("recovery",await readWorkspace());await replaceWorkspace(value);
    window.dispatchEvent(new Event("workshop-changed"));setMessage("Sicherung importiert.");
  }
  async function resolve(choice:"local"|"remote") {
    if(!window.confirm(choice==="local" ? "Den GitHub-Stand durch den lokalen Stand ersetzen?" :
      "Den lokalen Stand durch GitHub ersetzen? Der bisherige Stand wird lokal gesichert.")) return;
    await sync.run(choice);
  }
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget && !busy) onClose();}}>
    <div className="dialog atelier-dialog" role="dialog" aria-modal="true" aria-labelledby="workspace-settings-title">
      <div className="dialog-head"><div><div className="eyebrow">WERKSTATT</div><h2 id="workspace-settings-title">Sicherung & Geräte</h2></div>
        <button className="icon-btn" onClick={onClose} disabled={busy} aria-label="Schließen"><X size={20}/></button></div>
      <div className="settings-content">
        <p>Exportiere eine Sicherung deiner gesamten Werkstatt einschließlich Bildern. Die heruntergeladene JSON-Datei enthält deine Daten im Klartext.</p>
        <button className="secondary-btn" disabled={busy} onClick={()=>void act(async()=>{downloadBackup(await exportWorkspace());setMessage("Sicherung erstellt.");})}><Download size={17}/>Sicherung exportieren</button>
        {isStaticWorkshop && <>
          <label className="upload-label reference-upload"><Upload size={17}/>Sicherung importieren
            <input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";void act(()=>importFile(f));}}/></label>
          <button className="text-btn" disabled={busy} onClick={()=>void act(async()=>{
            const w=await recoveryWorkspace();if(!w) throw new Error("Noch keine Wiederherstellung vorhanden.");downloadBackup(w);
          })}>Wiederherstellung exportieren</button>
          <hr/><h3><ShieldCheck size={18}/> Verschlüsselter Geräteabgleich</h3>
          <p>Verwende ein separates privates GitHub-Repository und einen Fine-grained Token mit „Contents: Read and write“. Die Passphrase muss auf allen Geräten gleich sein. Token und geschützter Schlüssel bleiben in diesem Browserprofil.</p>
          {connected ? <>
            <p>Verbunden mit <strong>{connected}</strong></p>
            <button className="secondary-btn" disabled={busy} onClick={()=>void sync.run()}><RefreshCw size={17}/>Jetzt abgleichen</button>
            {sync.status==="conflict" && <div className="conflict-actions">
              <button className="secondary-btn" onClick={()=>void act(()=>resolve("remote"))}>GitHub-Stand übernehmen</button>
              <button className="secondary-btn" onClick={()=>void act(()=>resolve("local"))}>Lokalen Stand hochladen</button></div>}
            <button className="text-btn" disabled={busy} onClick={()=>void act(async()=>{
              await disconnectSync();setConnected("");await sync.run();setMessage("Verbindung auf diesem Gerät entfernt.");
            })}>Verbindung entfernen oder Schlüssel wechseln</button>
          </> : <form onSubmit={e=>{e.preventDefault();void act(connect);}}>
            <label>Privates Daten-Repository<input required placeholder="Benutzer/modellbau-schmiede-daten" value={repo} onChange={e=>setRepo(e.target.value)}/></label>
            <label>GitHub-Zugriffsschlüssel<input required type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)}/></label>
            <label>Passphrase<input required minLength={12} type="password" autoComplete="new-password" value={pass} onChange={e=>setPass(e.target.value)}/></label>
            <small>Beim ersten Abgleich wird ein leerer GitHub-Speicher mit dem lokalen Stand befüllt.</small>
            <button className="primary-btn" disabled={busy}><Cloud size={17}/>Verbindung prüfen und einrichten</button>
          </form>}
          {sync.message && <p className="error" role="alert">{sync.message}</p>}
        </>}
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </div>
      <div className="dialog-actions"><span className="spacer"/><button className="secondary-btn" onClick={onClose} disabled={busy}>Schließen</button></div>
    </div>
  </div>;
}
