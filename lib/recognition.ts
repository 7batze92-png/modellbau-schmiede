import type { ScanDetails } from "./scan-reference";

const makers = ["Tamiya","Revell","Aoshima","Fujimi","Hasegawa","AMT","MPC","Moebius","Italeri","Meng","Bandai","Airfix","Dragon","Trumpeter"];
const normalize = (s:string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const words = (s:string) => normalize(s).split(" ").filter(t=>t.length>1);
const stop = new Set(["the","model","kit","scale","plastic","assembly","series","made","japan","and"]);

function similarity(a:string,b:string) {
  if(a===b) return 1;
  if(Math.min(a.length,b.length)<3) return 0;
  if(a.startsWith(b) || b.startsWith(a)) return Math.min(a.length,b.length)/Math.max(a.length,b.length);
  if(Math.abs(a.length-b.length)>2) return 0;
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++) {
    const next=[i];
    for(let j=1;j<=b.length;j++) next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));
    row=next;
  }
  const distance=row[b.length];
  return distance<=2 && Math.max(a.length,b.length)>=5 ? 1-distance/Math.max(a.length,b.length) : 0;
}

export function findCandidates(text:string,known:ScanDetails[],barcode="") {
  const normalized=normalize(text), tokens=words(text);
  const rawCodes=(text.match(/\b[a-z0-9]{3,14}\b/gi) || []).filter(t=>/\d/.test(t)).map(t=>t.toUpperCase());
  // OCR often confuses these characters in otherwise numeric strings.
  const numericCodes=rawCodes.map(t=>t.replace(/O/g,"0").replace(/[IL]/g,"1").replace(/S/g,"5").replace(/B/g,"8").replace(/Z/g,"2")).filter(t=>/^\d{3,14}$/.test(t));
  const jan=barcode || (text.match(/\b\d{12,13}\b/g) || []).find(validJan) || "";
  const seen=new Set<string>();
  return known.flatMap(kit=>{
    const key=[normalize(kit.manufacturer),kit.number || kit.jan || normalize(kit.name),kit.scale].join("|");
    if(seen.has(key)) return [];
    seen.add(key);
    const maker=!!kit.manufacturer && (" "+normalized+" ").includes(" "+normalize(kit.manufacturer)+" ");
    const code=kit.number.toUpperCase();
    const exact=!!jan && (kit.jan===jan || kit.number===jan) ||
      code.length>=4 && (rawCodes.includes(code) || numericCodes.includes(code));
    const partial=!exact && code.length>=4 && numericCodes.some(n=>n.length>=3 && n.length<code.length && code.includes(n));
    const nameParts=[...new Set(words(kit.name).filter(t=>!stop.has(t) && t.length>=3))];
    const hits=nameParts.map(p=>Math.max(0,...tokens.map(t=>similarity(p,t)))).filter(s=>s>=.72);
    const nameScore=hits.reduce((a,b)=>a+b,0);
    const distinctive=nameParts.some(p=>p.length>=5 && tokens.some(t=>similarity(p,t)>=.85));
    const scale=text.match(/\b1\s*[:/]\s*(\d{1,3})\b/);
    const scaleConflict=!!scale && !!kit.scale && kit.scale!=="1:"+scale[1];
    if(!exact && !(partial && maker) && !(nameScore>=1.5 || distinctive || maker && nameScore>=.85)) return [];
    const score=(exact?12:0)+(partial?4:0)+(maker?3:0)+nameScore*2-(scaleConflict?5:0);
    const reason=exact?"Nummer oder Barcode":partial?"Teilnummer und Hersteller": "Ähnlicher Modellname";
    return [{kit,score,reason}];
  }).sort((a,b)=>b.score-a.score).slice(0,6);
}

export function validJan(s:string) {
  if(!/^\d{12,13}$/.test(s)) return false;
  const digits=[...s].map(Number), check=digits.pop()!;
  const sum=digits.reverse().reduce((a,d,i)=>a+d*(i%2===0 ? 3 : 1),0);
  return (10-sum%10)%10===check;
}
export function suggestKit(text:string, known:ScanDetails[], barcode="") {
  const normalized=normalize(text), tokens=new Set(words(text));
  const allMakers=[...new Set([...makers,...known.map(k=>k.manufacturer).filter(Boolean)])];
  const detected=allMakers.filter(m=>(" "+normalized+" ").includes(" "+normalize(m)+" "));
  const manufacturer=detected.length===1 ? detected[0] : "";
  const scaleMatch=text.match(/\b1\s*[:/]\s*(\d{1,3})\b/);
  const groupedCodes=(text.match(/\b\d{4,7}[- ]\d{4,8}\b/g) || []).map(s=>s.replace(/[- ]/g,""));
  const janCandidates=[barcode,...(text.match(/\b\d{12,13}\b/g) || []),...groupedCodes];
  const jan=janCandidates.find(validJan) || "";
  const numberMatch=text.match(/(?:item(?:\s*(?:no\.?|number))?|art(?:ikel)?\.?\s*(?:nr\.?|no\.?|number)?|kit\s*(?:no\.?|number)|#)\s*[.:#-]?\s*([a-z0-9][a-z0-9-]{2,11})\b/i);
  const number=numberMatch && !validJan(numberMatch[1]) && /\d/.test(numberMatch[1]) ? numberMatch[1] : "";
  const hasCode=(code:string) => {
    const n=normalize(code);
    return n.length>=4 && (" "+normalized+" ").includes(" "+n+" ");
  };
  const unique:ScanDetails[]=[];
  for(const k of known) {
    const index=unique.findIndex(p=>normalize(p.manufacturer)===normalize(k.manufacturer) &&
      (!p.scale || !k.scale || p.scale===k.scale) &&
      normalize(p.name)===normalize(k.name) &&
      ((!p.number || !k.number || normalize(p.number)===normalize(k.number)) &&
       (!p.jan || !k.jan || p.jan===k.jan)));
    if(index<0) unique.push(k);
    else unique[index]={...unique[index],jan:unique[index].jan || k.jan,number:unique[index].number || k.number};
  }
  const ranked=unique.map(k=>{
    const makerAgrees=!!manufacturer && normalize(manufacturer)===normalize(k.manufacturer);
    const makerConflicts=!!manufacturer && !makerAgrees;
    const scaleAgrees=!scaleMatch || !k.scale || k.scale==="1:"+scaleMatch[1];
    const barcodeMatch=!!jan && (k.jan===jan || k.number===jan);
    const codeMatch=!!k.number && (hasCode(k.number) || normalize(number)===normalize(k.number));
    const parts=[...new Set(words(k.name).filter(t=>!stop.has(t)))];
    const hits=parts.filter(t=>tokens.has(t)).length;
    const score=barcodeMatch ? 150 : makerConflicts || !scaleAgrees ? 0 :
      codeMatch && makerAgrees ? 100 : makerAgrees && hits>=2 && hits/parts.length>=.75 ? 20+hits : 0;
    return {kit:k,score};
  }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score);
  // Never pick an arbitrary variant when the evidence is tied.
  const match=ranked[0] && ranked[0].score!==ranked[1]?.score ? ranked[0].kit : undefined;
  const lines=text.split(/\r?\n/).map(s=>s.trim().replace(/\s+/g," ")).filter(Boolean);
  const candidate=lines.find(line=>{
    const n=normalize(line);
    return n.length>=5 && n.length<=70 && /[a-z]/i.test(line) &&
      !allMakers.some(m=>n===normalize(m)) &&
      !/scale|series|model kit|assembly|plastic|made in|copyright|www\.|ages|parts|level|item|artikel|no\./i.test(line) &&
      !/^\d/.test(line);
  }) || "";
  return {name:match?.name || candidate,manufacturer:match?.manufacturer || manufacturer,
    number:match?.number || number,scale:match?.scale || (scaleMatch ? "1:"+scaleMatch[1] : ""),
    jan:match?.jan || jan,numberLabel:match?.numberLabel,matchName:match?.name || ""};
}
