export type Status = "Unbekannt" | "Ungebaut" | "Geplant" | "In Arbeit" | "Fertig";
export const accessoryTypes = ["3D-gedruckte Felgen", "3D-Druckteil", "Zubehörfelgen", "Detail-Up-Satz", "Sonstiges"] as const;
export const accessoryStatuses = ["Geplant", "Vorhanden", "Eingebaut"] as const;
export const printStatuses = ["Geplant", "Gesliced", "Druckt", "Gedruckt", "Fehldruck"] as const;
export type Accessory = {
  type: typeof accessoryTypes[number]; name: string; maker: string; quantity: number; status: typeof accessoryStatuses[number]; notes: string;
  image?: string; printFile?: string; printStatus?: typeof printStatuses[number]; cost?: string; shopping?: boolean;
};
export type BuildStep = { name: string; done: boolean };
export type Kit = {
  id: string; kind: "kit"; name: string; manufacturer: string; number: string;
  scale: string; status: Status; shelfId: string; progress: number; notes: string;
  image: string; price: string; example?: boolean; version: number;
  numberLabel?: string; catalogSeries?: string; catalogSource?: string;
  jan?: string;
  referenceImages?: string[];
  accessories?: Accessory[];
  steps?: BuildStep[];
};
export type Shelf = { id: string; kind: "shelf"; name: string; version: number; parentId?: string };
export type RecordItem = Kit | Shelf;
export const statuses: Status[] = ["Unbekannt", "Ungebaut", "Geplant", "In Arbeit", "Fertig"];
export const shelfGroups = [
  { id: "regal-lackierung", name: "Regal Lackierung" },
  { id: "regal-tuer", name: "Regal Tür" },
  { id: "regal-werkbank", name: "Regal Werkbank" }
] as const;
export const isShelfGroup = (id: string) => shelfGroups.some(g => g.id === id);
export function shelfLabel(shelf: Shelf) {
  const group = shelfGroups.find(g => g.id === shelf.parentId);
  return group ? group.name + " · " + shelf.name : shelf.name;
}

export const seedShelves: Shelf[] = [
  { id: "shelf-a", kind: "shelf", name: "Regal A · Fach 1", version: 1 },
  { id: "shelf-b", kind: "shelf", name: "Regal A · Fach 2", version: 1 },
  { id: "shelf-c", kind: "shelf", name: "Regal B · Fach 1", version: 1 },
];
const base = { kind: "kit" as const, notes: "", price: "", example: true, version: 1 };
export const seedKits: Kit[] = [
  { ...base, id: "kit-1", name: "Ford Mustang GT4", manufacturer: "Tamiya", number: "24354", scale: "1:24", status: "Ungebaut", progress: 0, shelfId: "shelf-a", image: "/kit-images/mustang.jpg" },
  { ...base, id: "kit-2", name: "Porsche 911 GT1", manufacturer: "Tamiya", number: "24186", scale: "1:24", status: "In Arbeit", progress: 35, shelfId: "shelf-a", image: "/kit-images/porsche.jpg" },
  { ...base, id: "kit-3", name: "Nissan GT-R", manufacturer: "Tamiya", number: "", scale: "1:24", status: "Ungebaut", progress: 0, shelfId: "shelf-a", image: "/kit-images/nissan.jpg" },
  { ...base, id: "kit-4", name: "’79 Pontiac Firebird Trans Am", manufacturer: "Revell", number: "07710", scale: "1:8", status: "In Arbeit", progress: 15, shelfId: "shelf-b", image: "/kit-images/pontiac.jpg" },
  { ...base, id: "kit-5", name: "Lamborghini Huracán LP610-4", manufacturer: "Aoshima", number: "", scale: "1:24", status: "Ungebaut", progress: 0, shelfId: "shelf-c", image: "/kit-images/huracan.jpg" },
  { ...base, id: "kit-6", name: "Toyota GR86", manufacturer: "Tamiya", number: "", scale: "1:24", status: "Fertig", progress: 100, shelfId: "shelf-c", image: "/kit-images/toyota.jpg" },
];
