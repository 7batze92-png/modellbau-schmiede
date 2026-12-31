import type { Kit } from "./workshop";
import views from "./vehicle-views.json" with { type:"json" };

export type VehicleView = {
  manufacturer:string;number:string;jan:string;name:string;scale:string;image:string;source:string;
};
const nameKey=(s:string)=>s.toLowerCase().replace(/[^a-z0-9äöü]+/g,"");
const codeKey=(s:string)=>s.trim().replace(/^0+(?=\d)/,"").toLowerCase();

// A series number alone is not a unique identifier for Japanese kits.
export function matchVehicleView(kit:Pick<Kit,"manufacturer"|"number"|"name"|"scale"|"jan">, candidates:VehicleView[]=views):VehicleView|undefined {
  const maker=kit.manufacturer.trim().toLowerCase();
  const matches=candidates.filter(v=>{
    if(v.manufacturer.toLowerCase()!==maker || (kit.scale && v.scale!==kit.scale)) return false;
    const jan=(kit.jan || (/^\d{13}$/.test(kit.number.trim()) ? kit.number : "")).trim();
    if(jan && v.jan) return jan===v.jan;
    if(jan && maker!=="tamiya") return false;
    if((maker==="tamiya" || maker==="revell") && kit.number.trim() && v.number)
      return codeKey(kit.number)===codeKey(v.number);
    return !!nameKey(kit.name) && nameKey(kit.name)===nameKey(v.name);
  });
  return matches.length===1 ? matches[0] : undefined;
}
