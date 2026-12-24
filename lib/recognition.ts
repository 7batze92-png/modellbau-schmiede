import type { Kit } from "./workshop";

const makers = ["Tamiya", "Revell", "Aoshima", "Hasegawa", "Fujimi", "AMT", "MPC", "Moebius", "Italeri", "Meng", "Bandai", "Airfix", "Dragon", "Trumpeter"];
const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const tokens = (s: string) => normalize(s).split(" ").filter(t => t.length > 1);

export function suggestKit(text: string, known: Pick<Kit,"name"|"manufacturer"|"number"|"scale">[]) {
  const clean = normalize(text);
  const words = new Set(tokens(text));
  const manufacturer = makers.find(m => words.has(normalize(m))) || "";
  const scaleMatch = text.match(/\b1\s*[:/]\s*(\d{1,4})\b/);
  const numberMatch = text.match(/(?:item(?:\s*(?:no|number))?|art(?:ikel)?\.?\s*(?:nr|no|number)?|kit\s*(?:no|number)|#)\s*[.:#-]?\s*(\d{4,8})\b/i);
  const number = numberMatch?.[1] || "";
  const ranked = known.map(k => {
    const parts = tokens(k.name).filter(t => !["the","de","am"].includes(t));
    const hits = parts.filter(t => words.has(t)).length;
    const exactNumber = !!k.number && new RegExp("\\b" + k.number.replace(/\D/g,"") + "\\b").test(text) && k.number.length >= 4;
    const score = exactNumber ? 100 : parts.length >= 2 && hits >= 2 ? hits / parts.length * 10 + hits : 0;
    return { kit: k, score };
  }).sort((a,b) => b.score - a.score);
  const match = ranked[0]?.score >= 7 ? ranked[0].kit : undefined;
  const lines = text.split(/\r?\n/).map(s => s.trim().replace(/\s+/g," ")).filter(Boolean);
  const candidate = lines.find(line => {
    const n = normalize(line);
    return n.length >= 5 && n.length <= 70 && /[a-z]/i.test(line) &&
      !makers.some(m => n === normalize(m)) &&
      !/scale|series|model kit|assembly|plastic|made in|copyright|www |ages |parts|level|item|artikel|no\./i.test(line) &&
      !/^\d/.test(line);
  }) || "";
  return {
    name: match?.name || candidate,
    manufacturer: manufacturer || match?.manufacturer || "",
    number: number || match?.number || "",
    scale: scaleMatch ? "1:" + scaleMatch[1] : match?.scale || "",
    matchName: match?.name || "",
    normalized: clean
  };
}

