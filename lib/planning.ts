import type { Kit } from "@/lib/workshop";

export function euroCents(value?: string): number | null {
  const raw = (value || "").trim().replace(/\s|€/g,"");
  if (!raw) return null;
  let normalized = raw;
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(raw)) normalized = raw.replace(/\./g,"").replace(",",".");
  else if (/^\d+(,\d{1,2})?$/.test(raw)) normalized = raw.replace(",",".");
  else if (!/^\d+\.\d{1,2}$/.test(raw)) return null;
  const amount = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}
export const formatEuro = (cents: number) => new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(cents / 100);
export function kitCosts(kit: Pick<Kit,"price"|"accessories">) {
  const values = [euroCents(kit.price), ...(kit.accessories || []).map(a => euroCents(a.cost))];
  return { total:values.reduce<number>((sum,v) => sum + (v || 0),0), missing:values.filter(v => v === null).length };
}
export function stepProgress(steps: Kit["steps"]) {
  return steps?.length ? Math.round(100 * steps.filter(s => s.done).length / steps.length) : 0;
}
