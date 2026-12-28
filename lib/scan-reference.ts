import { readWorkspace, updateWorkspace } from "./workspace-store";
import type { Kit } from "./workshop";
import { validJan } from "./recognition";

export type ScanDetails = Pick<Kit,"name"|"manufacturer"|"number"|"scale"|"jan"|"numberLabel">;
export type ScanReference = ScanDetails & { id:string };

export async function scanReferences():Promise<ScanReference[]> {
  return (await readWorkspace()).scanReferences || [];
}
export async function saveScanReference(details:ScanDetails,id?:string) {
  const clean:ScanDetails={name:details.name.trim(),manufacturer:details.manufacturer.trim(),
    number:details.number.trim(),scale:details.scale.trim(),jan:details.jan?.trim() || "",
    numberLabel:details.numberLabel};
  if(!clean.name || !clean.manufacturer || (!clean.number && !clean.jan))
    throw new Error("Modell, Hersteller und Artikelnummer oder JAN werden benötigt.");
  if(clean.jan && !validJan(clean.jan)) throw new Error("Die JAN muss 12 oder 13 Ziffern mit gültiger Prüfziffer enthalten.");
  await updateWorkspace(w=>{
    const refs=w.scanReferences || (w.scanReferences=[]);
    const same=(r:ScanReference)=>r.manufacturer.toLowerCase()===clean.manufacturer.toLowerCase() &&
      ((!!clean.number && r.number.toLowerCase()===clean.number.toLowerCase()) ||
       (!!clean.jan && r.jan===clean.jan)) && r.scale===clean.scale;
    const index=id ? refs.findIndex(r=>r.id===id) : refs.findIndex(same);
    const ref={...clean,id:id || (index>=0 ? refs[index].id : crypto.randomUUID())};
    if(index>=0) refs[index]=ref; else refs.push(ref);
  });
  window.dispatchEvent(new Event("workshop-changed"));
}
export async function deleteScanReference(id:string) {
  await updateWorkspace(w=>{w.scanReferences=(w.scanReferences || []).filter(r=>r.id!==id);});
  window.dispatchEvent(new Event("workshop-changed"));
}
