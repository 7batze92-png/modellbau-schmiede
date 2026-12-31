import type { KitDetails } from "./kit-reference";

export type SearchKit = KitDetails & { source?:string; series?:string; seriesNumber?:string };
export const kitManufacturers=["Tamiya","Revell","Fujimi","Aoshima"] as const;
export function validJan(s:string) {
  if(!/^\d{12,13}$/.test(s)) return false;
  const digits=[...s].map(Number), check=digits.pop()!;
  const sum=digits.reverse().reduce((a,d,i)=>a+d*(i%2===0 ? 3 : 1),0);
  return (10-sum%10)%10===check;
}
const clean=(s:string)=>s.toLowerCase().trim().replace(/^(?:artikel(?:nummer|nr)?|bausatz(?:nummer|nr)?|item(?:\s*no)?|no\.?|nr\.?)\s*[:.#-]?\s*/,"").replace(/[^a-z0-9]/g,"");
const numeric=(s:string)=>/^\d+$/.test(s) ? s.replace(/^0+(?=\d)/,"") : s;
export function searchKits(manufacturer:string,query:string,items:SearchKit[]) {
  const q=clean(query);
  if(!q || !manufacturer.trim()) return [];
  const maker=manufacturer.trim().toLowerCase();
  const seen=new Set<string>();
  return items.filter(k=>k.manufacturer.trim().toLowerCase()===maker).flatMap(kit=>{
    const codes=[kit.number,kit.jan || "",kit.seriesNumber || ""].filter(Boolean).map(clean);
    const exact=codes.some(c=>c===q || numeric(c)===numeric(q));
    const partial=q.length>=2 && codes.some(c=>c.includes(q) || numeric(c).includes(numeric(q)));
    if(!exact && !partial) return [];
    const key=[kit.manufacturer.toLowerCase(),kit.number || kit.jan || kit.name,kit.scale,kit.name.toLowerCase()].join("|");
    if(seen.has(key)) return [];
    seen.add(key);
    return [{kit,exact}];
  }).sort((a,b)=>Number(b.exact)-Number(a.exact) || a.kit.name.localeCompare(b.kit.name));
}
export function searchLink(manufacturer:string,number:string) {
  return "https://www.scalemates.com/search.php?q="+encodeURIComponent([manufacturer.trim(),number.trim()].filter(Boolean).join(" "));
}
export const officialSearch:Record<string,string>={
  Tamiya:"https://www.tamiya.com/english/products/list.html?genre_item=e_101050",
  Revell:"https://www.revell.de/",
  Fujimi:"https://www.fujimimokei.com/item/category/33",
  Aoshima:"https://www.aoshima-bk.co.jp/en/product/"
};
