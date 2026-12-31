import { readWorkspace } from "./workspace-store";
import type { Kit } from "./workshop";

export type KitDetails = Pick<Kit,"name"|"manufacturer"|"number"|"scale"|"jan"|"numberLabel">;
export type KitReference = KitDetails & { id:string };

// Keep the existing storage field for compatibility with older backups and devices.
export async function readKitReferences():Promise<KitReference[]> {
  return (await readWorkspace()).scanReferences || [];
}
