import data from "./catalog-data.json";
import type { Kit } from "./workshop";

export type CatalogItem = {
  manufacturer: string; name: string; number: string; scale: string;
  numberLabel: string; series: string; source: string;
};
export const manufacturers = ["Tamiya", "Revell", "Fujimi", "Aoshima"] as const;
export const catalog = data as CatalogItem[];

export function applyCatalog<T extends Omit<Kit,"id"|"version">>(kit: T, item: CatalogItem): T {
  return { ...kit, name: item.name, manufacturer: item.manufacturer, number: item.number,
    scale: item.scale, numberLabel: item.numberLabel, catalogSeries: item.series, catalogSource: item.source };
}
