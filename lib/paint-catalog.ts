import colors from "./paint-catalog-data.json";
import { paintSeries, type PaintSeries } from "./atelier";

export type CatalogPaint = {
  maker: string;
  series: PaintSeries;
  code: string;
  name: string;
  finish: string;
  color: string;
  url: string;
};

export const paintCatalog = colors as CatalogPaint[];
export { paintSeries };
