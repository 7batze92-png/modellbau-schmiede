import data from "./scan-manufacturer-data.json";
import type { ScanDetails } from "./scan-reference";

// Manufacturer metadata is used only for recognition. It is not the collection catalog.
export const manufacturerReferences=data as (ScanDetails & {source:string})[];
