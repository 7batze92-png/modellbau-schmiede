"use client";
import { useId } from "react";
import type { DesignPoint, DesignRegion, VehicleDesign } from "@/lib/atelier";

const shapes:Record<string,string>={
  body:"M64 224 L89 195 Q105 183 153 177 L253 159 Q305 112 384 105 L472 105 Q527 111 579 159 L677 174 Q716 179 734 207 L747 244 L728 263 L674 270 L113 270 L67 254 Z",
  hood:"M89 195 Q112 181 153 177 L253 159 L285 167 L239 194 L136 211 Z",
  roof:"M253 159 Q305 112 384 105 L472 105 Q513 109 552 138 L579 159 L546 166 L282 166 Z",
  front:"M64 224 L89 195 L136 211 L127 245 L113 270 L67 254 Z",
  rear:"M677 174 Q716 179 734 207 L747 244 L728 263 L678 268 L688 225 Z",
  doorFront:"M280 170 L265 232 Q282 240 302 240 L424 239 L430 169 Z",
  doorRear:"M438 169 L448 238 L554 236 Q570 232 580 211 L568 171 Z",
  sill:"M222 240 L566 238 L591 267 L218 269 Z",
  accent:"M260 200 L553 191 L568 201 L278 216 Z"
};
const templateRegions:DesignRegion[]=[
  {id:"body",name:"Karosserie",color:"#2878c8"},
  {id:"hood",name:"Motorhaube",color:"#2878c8"},
  {id:"roof",name:"Dach",color:"#2878c8"},
  {id:"front",name:"Frontstoßfänger",color:"#2878c8"},
  {id:"rear",name:"Heckstoßfänger",color:"#2878c8"},
  {id:"doorFront",name:"Vordere Tür",color:"#2878c8"},
  {id:"doorRear",name:"Hintere Tür",color:"#2878c8"},
  {id:"sill",name:"Seitenschweller",color:"#2878c8"},
  {id:"accent",name:"Zierstreifen",color:"#2878c8"}
];
export const newVehicleDesign=():VehicleDesign=>({background:"template",regions:templateRegions.map(r=>({...r}))});
const validColor=(s:string)=>/^#[0-9a-f]{6}$/i.test(s);
export function VehiclePreview({design,selected,onSelect,onPoint,points=[],onImageError}:{
  design:VehicleDesign;selected?:string;onSelect?:(id:string)=>void;onPoint?:(p:DesignPoint)=>void;points?:DesignPoint[];onImageError?:()=>void;
}) {
  const titleId=useId();
  const clipPrefix=titleId.replace(/[^a-zA-Z0-9_-]/g,"");
  const box=design.viewport || {x:0,y:0,width:800,height:360};
  const pathFor=(p:DesignPoint[])=>p.length ? "M"+p.map(v=>v.x+" "+v.y).join(" L")+" Z" : "";
  function point(e:React.PointerEvent<SVGSVGElement>) {
    if(!onPoint) return;
    const svg=e.currentTarget, matrix=svg.getScreenCTM();
    if(!matrix) return;
    const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
    const v=p.matrixTransform(matrix.inverse());
    onPoint({x:Math.round(Math.max(box.x,Math.min(box.x+box.width,v.x))*10)/10,
      y:Math.round(Math.max(box.y,Math.min(box.y+box.height,v.y))*10)/10});
  }
  const interaction=(id:string)=>onSelect ? {
    role:"button",tabIndex:0,"aria-label":design.regions.find(r=>r.id===id)?.name || id,
    onClick:(e:React.MouseEvent)=>{e.stopPropagation();onSelect(id);},
    onKeyDown:(e:React.KeyboardEvent)=>{if(e.key==="Enter" || e.key===" "){e.preventDefault();onSelect(id);}}
  } : {};
  return <svg className={"vehicle-preview"+(onPoint?" drawing":"")} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} role={onSelect?"group":"img"}
    aria-labelledby={titleId} onPointerDown={point}>
    <title id={titleId}>Fahrzeug Lackierungsansicht</title>
    <rect width="800" height="360" fill="#192737"/>
    {design.background==="photo" ? <>
      {design.photo && <image href={design.photo} width="800" height="360" preserveAspectRatio="xMidYMid meet" onError={onImageError}/>}
      {design.regions.filter(r=>r.points && r.points.length>=3).map((r,i)=>{
        const outer=pathFor(r.points!),holes=(r.holes || []).map(pathFor).join(" ");
        const clipId=clipPrefix+"-clip-"+i,active=r.active!==false;
        return <g key={r.id}>
          {!!holes && <defs><clipPath id={clipId}><path d={outer}/></clipPath></defs>}
          <path d={outer+" "+holes} fillRule="evenodd" clipPath={holes?"url(#"+clipId+")":undefined}
            fill={active && validColor(r.color)?r.color:"transparent"} fillOpacity={active ? design.opacity ?? .65 : 0}
            stroke={selected===r.id?"#ffffff":active?"#a8c9ec":"transparent"} strokeWidth={selected===r.id?1.7:1}
            pointerEvents="visiblePainted" {...(onPoint?{}:interaction(r.id))} style={{cursor:onSelect&&!onPoint?"pointer":undefined}}>
            <title>{r.name}</title>
          </path>
        </g>;
      })}
      {!!points.length && <><polyline points={points.map(p=>p.x+","+p.y).join(" ")} fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="6 4"/>
        {points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="5" fill="#fff" stroke="#1976d2" strokeWidth="2"/>)}</>}
    </> : <>
      <path d="M43 280 H762" stroke="#405269" strokeWidth="2"/>
      <ellipse cx="407" cy="279" rx="340" ry="12" fill="#101b29"/>
      {Object.entries(shapes).map(([id,d])=>{
        const r=design.regions.find(r=>r.id===id);
        return <path key={id} d={d} fill={r && validColor(r.color)?r.color:"#2878c8"} stroke={selected===id?"#fff":"#182638"}
          strokeWidth={selected===id?3.5:2} strokeLinejoin="round" {...interaction(id)}
          style={{cursor:onSelect?"pointer":undefined}}/>;
      })}
      <g pointerEvents="none">
        <path d="M285 161 Q326 124 370 123 L429 122 L426 161 Z" fill="#263e53" stroke="#111e2c" strokeWidth="4"/>
        <path d="M440 123 Q482 125 518 147 L546 161 L438 161 Z" fill="#263e53" stroke="#111e2c" strokeWidth="4"/>
        <path d="M306 157 Q335 133 366 130 L404 130" fill="none" stroke="#8ba9c0" strokeWidth="3" opacity=".65"/>
        <path d="M280 170 L265 232 Q282 240 302 240 L424 239 L430 169 M438 169 L448 238 L554 236 Q570 232 580 211 L568 171" fill="none" stroke="#172536" strokeWidth="2.5"/>
        <path d="M387 182 h28 M502 179 h24" stroke="#c6d6e5" strokeWidth="4" strokeLinecap="round"/>
        <path d="M81 211 L124 202 L139 207 L113 220 L79 223 Z" fill="#dbeaf2" stroke="#233246" strokeWidth="2"/>
        <path d="M701 195 L729 207 L737 219 L707 214 Z" fill="#e45952" stroke="#263246" strokeWidth="2"/>
        <path d="M78 241 L116 241 L109 254 L78 252 Z M705 242 L738 239 L733 252 L700 258 Z" fill="#172333"/>
        {[177,627].map(x=><g key={x}>
          <circle cx={x} cy="255" r="48" fill="#111923" stroke="#293647" strokeWidth="5"/>
          <circle cx={x} cy="255" r="32" fill="#45576a" stroke="#9aaec0" strokeWidth="3"/>
          {Array.from({length:6},(_,i)=><path key={i} d={`M${x-4} 250 L${x-5} 226 L${x+4} 226 L${x+4} 250 Z`}
            transform={`rotate(${i*60} ${x} 255)`} fill="#a2b3c2"/>)}
          <circle cx={x} cy="255" r="8" fill="#26384a" stroke="#b7c6d2" strokeWidth="2"/>
        </g>)}
        <path d="M124 191 L236 174 M302 168 L513 168" stroke="#fff" strokeWidth="3" opacity=".22" fill="none"/>
      </g>
    </>}
  </svg>;
}
