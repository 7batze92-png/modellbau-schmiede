export const entryCategories = ["paint","tool","wish","paintPlan","conversion","diary"] as const;
export type EntryCategory = typeof entryCategories[number];
export const paintBrands = ["Vallejo","Tamiya"] as const;
export const paintSeries = ["Model Air","Game Air","X","XF","LP"] as const;
export type PaintSeries = typeof paintSeries[number];
export const paintFinishes = ["Glanz","Seidenmatt","Matt","Metallic","Klarlack","Sonstiges"] as const;
export const entryStatuses: Partial<Record<EntryCategory,string[]>> = {
  tool:["Vorhanden","Wartung","Ausgeliehen"], wish:["Gewünscht","Bestellt","Übernommen"],
  paintPlan:["Geplant","Erledigt"], conversion:["Geplant","In Arbeit","Fertig"]
};
export const entryInfo: Record<EntryCategory,{title:string; singular:string; description:string}> = {
  paint:{title:"Farbdatenbank",singular:"Farbe",description:"Deine Farben mit Hersteller, Farbnummer und Lagerbestand."},
  tool:{title:"Werkzeuge",singular:"Werkzeug",description:"Werkzeuge und Geräte für deine Werkbank."},
  wish:{title:"Wunschliste",singular:"Wunsch",description:"Bausätze und Zubehör, die du dir anschaffen möchtest."},
  paintPlan:{title:"Lackierplan",singular:"Lackierschritt",description:"Plane Farben und Lackierarbeiten für deine Modelle."},
  conversion:{title:"Umbauplanung",singular:"Umbau",description:"Dokumentiere Umbauten mit Vorher- und Nachher-Bildern."},
  diary:{title:"Bautagebuch",singular:"Tagebucheintrag",description:"Halte deinen Baufortschritt mit Datum und Fotos fest."}
};
export type DesignPoint = {x:number;y:number};
export type DesignRegion = {
  id:string; name:string; color:string; paintId?:string; paintLabel?:string; points?:DesignPoint[]; holes?:DesignPoint[][]; active?:boolean;
};
export type VehicleDesign = {
  background:"template"|"photo"; photo?:string; source?:string; viewLabel?:string; regions:DesignRegion[]; opacity?:number;
  viewport?:{x:number;y:number;width:number;height:number};
};
export type AtelierEntry = {
  id:string; kind:"entry"; category:EntryCategory; version:number; name:string;
  kitId?:string; maker?:string; series?:string; code?:string; color?:string; finish?:string; quantity?:number;
  location?:string; status?:string; cost?:string; url?:string; notes?:string; date?:string;
  paintId?:string; surface?:string; method?:string; scale?:string;
  image?:string; beforeImage?:string; afterImage?:string; vehicleDesign?:VehicleDesign;
};
export const linkedCategory = (c:EntryCategory) => ["paintPlan","conversion","diary"].includes(c);
