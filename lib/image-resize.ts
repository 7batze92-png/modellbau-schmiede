export async function resizeImage(file: File, maxChars = 640000): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * ratio); canvas.height = Math.round(bitmap.height * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Bild konnte nicht verarbeitet werden.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  let result = canvas.toDataURL("image/jpeg", .82);
  for (const quality of [.68,.54,.42]) {
    if (result.length <= maxChars) break;
    result = canvas.toDataURL("image/jpeg", quality);
  }
  while (result.length > maxChars && Math.max(canvas.width,canvas.height) > 320) {
    const smaller = document.createElement("canvas");
    smaller.width = Math.max(1,Math.round(canvas.width * .75)); smaller.height = Math.max(1,Math.round(canvas.height * .75));
    smaller.getContext("2d")?.drawImage(canvas,0,0,smaller.width,smaller.height);
    result = smaller.toDataURL("image/jpeg",.65);
    canvas.width = smaller.width; canvas.height = smaller.height; ctx.drawImage(smaller,0,0);
  }
  if (result.length > maxChars) throw new Error("Das Bild ist zu groß.");
  return result;
}
