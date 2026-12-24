import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const root=fileURLToPath(new URL(".",import.meta.url));
export default defineConfig({
  root:resolve(root,"pwa"),base:"./",publicDir:resolve(root,"public"),
  plugins:[react()],resolve:{alias:{"@":root}},
  define:{__STATIC_WORKSHOP__:"true"},
  build:{outDir:resolve(root,"dist-pages"),emptyOutDir:true}
});
